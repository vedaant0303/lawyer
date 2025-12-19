/**
 * Sambidhan AI - AI Service
 * Handles all AI-related functionality using Google Gemini 2.5 Flash
 */

class AIService {
    constructor() {
        this.apiKey = CONFIG.GEMINI_API_KEY;
        this.model = CONFIG.GEMINI_MODEL;
        this.apiUrl = CONFIG.GEMINI_API_URL;
        this.systemPrompt = CONFIG.LEGAL_AI_SYSTEM_PROMPT;
        this.conversationHistory = [];
        this.isProcessing = false;
    }

    /**
     * Send a message to the AI and get a response
     * @param {string} userMessage - The user's question
     * @param {string} context - Optional additional context
     * @returns {Promise<string>} - The AI's response
     */
    async chat(userMessage, context = '') {
        if (!CONFIG.isGeminiConfigured()) {
            return this.getDemoResponse(userMessage);
        }

        if (this.isProcessing) {
            throw new Error('Please wait for the current request to complete.');
        }

        this.isProcessing = true;

        try {
            // Build conversation contents with system prompt and history
            const contents = [];

            // Add previous conversation history for context
            if (this.conversationHistory.length > 0) {
                // Limit history to last 10 exchanges to avoid token limits
                const recentHistory = this.conversationHistory.slice(-20);
                contents.push(...recentHistory);
            }

            // Add the new user message
            const userContent = {
                role: 'user',
                parts: [{
                    text: this.conversationHistory.length === 0
                        ? `${this.systemPrompt}\n\n${context ? `Context: ${context}\n\n` : ''}User Query: ${userMessage}`
                        : `${context ? `Context: ${context}\n\n` : ''}${userMessage}`
                }]
            };
            contents.push(userContent);

            // Build the request for Gemini 2.5 Flash
            const requestBody = {
                contents: contents,
                generationConfig: {
                    temperature: 0.8,
                    topK: 64,
                    topP: 0.95,
                    maxOutputTokens: 8192,
                    candidateCount: 1,
                },
                safetySettings: [
                    {
                        category: 'HARM_CATEGORY_HARASSMENT',
                        threshold: 'BLOCK_MEDIUM_AND_ABOVE'
                    },
                    {
                        category: 'HARM_CATEGORY_HATE_SPEECH',
                        threshold: 'BLOCK_MEDIUM_AND_ABOVE'
                    },
                    {
                        category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
                        threshold: 'BLOCK_MEDIUM_AND_ABOVE'
                    },
                    {
                        category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
                        threshold: 'BLOCK_MEDIUM_AND_ABOVE'
                    }
                ]
            };

            console.log('Calling Gemini 2.5 Flash API...');

            const response = await fetch(
                `${this.apiUrl}/${this.model}:generateContent?key=${this.apiKey}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify(requestBody)
                }
            );

            if (!response.ok) {
                const error = await response.json();
                console.error('Gemini API Error:', error);
                throw new Error(error.error?.message || 'Failed to get AI response');
            }

            const data = await response.json();

            // Extract the response text
            const aiResponse = data.candidates?.[0]?.content?.parts?.[0]?.text ||
                'I apologize, but I could not generate a response. Please try again.';

            // Add to conversation history (store the raw user message without system prompt)
            this.conversationHistory.push({
                role: 'user',
                parts: [{ text: userMessage }]
            });

            this.conversationHistory.push({
                role: 'model',
                parts: [{ text: aiResponse }]
            });

            console.log('AI Response received successfully');
            return this.formatResponse(aiResponse);

        } catch (error) {
            console.error('AI Chat Error:', error);
            throw error;
        } finally {
            this.isProcessing = false;
        }
    }

    /**
     * Stream a message to the AI and get response in chunks
     * @param {string} userMessage - The user's question
     * @param {function} onChunk - Callback for each chunk received
     * @returns {Promise<string>} - The complete AI response
     */
    async streamChat(userMessage, onChunk) {
        if (!CONFIG.isGeminiConfigured()) {
            const demoResponse = this.getDemoResponse(userMessage);
            onChunk(demoResponse);
            return demoResponse;
        }

        if (this.isProcessing) {
            throw new Error('Please wait for the current request to complete.');
        }

        this.isProcessing = true;

        try {
            const contents = [];

            if (this.conversationHistory.length > 0) {
                const recentHistory = this.conversationHistory.slice(-20);
                contents.push(...recentHistory);
            }

            const userContent = {
                role: 'user',
                parts: [{
                    text: this.conversationHistory.length === 0
                        ? `${this.systemPrompt}\n\nUser Query: ${userMessage}`
                        : userMessage
                }]
            };
            contents.push(userContent);

            const requestBody = {
                contents: contents,
                generationConfig: {
                    temperature: 0.8,
                    topK: 64,
                    topP: 0.95,
                    maxOutputTokens: 8192,
                },
            };

            const response = await fetch(
                `${this.apiUrl}/${this.model}:streamGenerateContent?key=${this.apiKey}&alt=sse`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify(requestBody)
                }
            );

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error?.message || 'Failed to get AI response');
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let fullResponse = '';

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value);
                const lines = chunk.split('\n');

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        try {
                            const jsonData = JSON.parse(line.slice(6));
                            const text = jsonData.candidates?.[0]?.content?.parts?.[0]?.text || '';
                            if (text) {
                                fullResponse += text;
                                onChunk(this.formatResponse(fullResponse));
                            }
                        } catch (e) {
                            // Skip malformed JSON
                        }
                    }
                }
            }

            // Add to conversation history
            this.conversationHistory.push({
                role: 'user',
                parts: [{ text: userMessage }]
            });
            this.conversationHistory.push({
                role: 'model',
                parts: [{ text: fullResponse }]
            });

            return this.formatResponse(fullResponse);

        } catch (error) {
            console.error('AI Stream Error:', error);
            throw error;
        } finally {
            this.isProcessing = false;
        }
    }

    /**
     * Send a message with an image to the AI for visual analysis
     * Gemini 2.5 Flash supports multimodal (vision) capabilities
     * @param {string} userMessage - The user's question about the image
     * @param {string} imageBase64 - Base64 encoded image data
     * @param {string} mimeType - Image MIME type (e.g., 'image/jpeg', 'image/png')
     * @returns {Promise<string>} - The AI's response
     */
    async chatWithImage(userMessage, imageBase64, mimeType = 'image/jpeg') {
        if (!CONFIG.isGeminiConfigured()) {
            return this.getDemoResponse(userMessage);
        }

        if (this.isProcessing) {
            throw new Error('Please wait for the current request to complete.');
        }

        this.isProcessing = true;

        try {
            // Build the multimodal content with image
            const contents = [];

            // Add system prompt for first message
            const systemContext = this.conversationHistory.length === 0
                ? `${this.systemPrompt}\n\n`
                : '';

            // Create multimodal user content with both image and text
            const userContent = {
                role: 'user',
                parts: [
                    {
                        inline_data: {
                            mime_type: mimeType,
                            data: imageBase64
                        }
                    },
                    {
                        text: `${systemContext}The user has uploaded an image of a legal document for analysis.\n\nUser's Question: ${userMessage || 'Please analyze this legal document image.'}\n\nPlease analyze the image and provide:\n1. Document type identification\n2. Key information visible in the document\n3. Legal interpretation and analysis\n4. Any relevant laws, sections, or articles that apply\n5. Recommendations or concerns`
                    }
                ]
            };
            contents.push(userContent);

            // Build the request for Gemini 2.5 Flash with vision
            const requestBody = {
                contents: contents,
                generationConfig: {
                    temperature: 0.7,
                    topK: 40,
                    topP: 0.95,
                    maxOutputTokens: 8192,
                    candidateCount: 1,
                },
                safetySettings: [
                    {
                        category: 'HARM_CATEGORY_HARASSMENT',
                        threshold: 'BLOCK_MEDIUM_AND_ABOVE'
                    },
                    {
                        category: 'HARM_CATEGORY_HATE_SPEECH',
                        threshold: 'BLOCK_MEDIUM_AND_ABOVE'
                    },
                    {
                        category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
                        threshold: 'BLOCK_MEDIUM_AND_ABOVE'
                    },
                    {
                        category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
                        threshold: 'BLOCK_MEDIUM_AND_ABOVE'
                    }
                ]
            };

            console.log('Calling Gemini 2.5 Flash Vision API for image analysis...');

            const response = await fetch(
                `${this.apiUrl}/${this.model}:generateContent?key=${this.apiKey}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify(requestBody)
                }
            );

            if (!response.ok) {
                const error = await response.json();
                console.error('Gemini Vision API Error:', error);
                throw new Error(error.error?.message || 'Failed to analyze image');
            }

            const data = await response.json();

            // Extract the response text
            const aiResponse = data.candidates?.[0]?.content?.parts?.[0]?.text ||
                'I apologize, but I could not analyze the image. Please try again with a clearer image.';

            // Add to conversation history (text only for history)
            this.conversationHistory.push({
                role: 'user',
                parts: [{ text: `[Image Analysis Request] ${userMessage}` }]
            });

            this.conversationHistory.push({
                role: 'model',
                parts: [{ text: aiResponse }]
            });

            console.log('Image analysis completed successfully');
            return this.formatResponse(aiResponse);

        } catch (error) {
            console.error('AI Image Analysis Error:', error);
            throw error;
        } finally {
            this.isProcessing = false;
        }
    }

    /**
     * Analyze a document using AI
     * @param {string} documentText - The document text to analyze
     * @param {string} analysisType - Type of analysis to perform
     * @returns {Promise<object>} - Analysis results
     */
    async analyzeDocument(documentText, analysisType = 'general') {
        const prompts = {
            general: `Analyze this legal document and provide:
1. Document Type and Summary
2. Key Parties Involved
3. Important Clauses/Sections
4. Potential Legal Issues or Concerns
5. Relevant Laws/Statutes that apply
6. Recommendations

Document:
${documentText}`,

            contract: `Analyze this contract and provide:
1. Contract Type and Purpose
2. Parties and their Obligations
3. Key Terms and Conditions
4. Important Dates and Deadlines
5. Potential Risks and Red Flags
6. Missing Clauses (if any)
7. Recommendations for the client

Contract:
${documentText}`,

            case: `Analyze this case document and provide:
1. Case Summary
2. Legal Issues Involved
3. Applicable Laws and Precedents
4. Arguments for Both Sides
5. Probable Outcome Analysis
6. Strategic Recommendations

Case Document:
${documentText}`
        };

        const prompt = prompts[analysisType] || prompts.general;
        return await this.chat(prompt);
    }

    /**
     * Draft a legal document using AI
     * @param {string} documentType - Type of document to draft
     * @param {object} details - Details for the document
     * @returns {Promise<string>} - The drafted document
     */
    async draftDocument(documentType, details) {
        const prompt = `Draft a ${documentType} with the following details:
${JSON.stringify(details, null, 2)}

Please provide a complete, professional legal document following Indian legal standards and formats.`;

        return await this.chat(prompt);
    }

    /**
     * Compare two legal texts
     * @param {string} text1 - First text
     * @param {string} text2 - Second text
     * @returns {Promise<string>} - Comparison analysis
     */
    async compareTexts(text1, text2) {
        const prompt = `Compare these two legal texts and provide:
1. Key Similarities
2. Key Differences
3. Implications of the Differences
4. Which text is more favorable and for whom
5. Recommendations

Text 1:
${text1}

Text 2:
${text2}`;

        return await this.chat(prompt);
    }

    /**
     * Get case law analysis
     * @param {string} caseDetails - Case details or citation
     * @returns {Promise<string>} - Case analysis
     */
    async analyzeCaseLaw(caseDetails) {
        const prompt = `Provide a detailed analysis of this case:
${caseDetails}

Include:
1. Case Facts Summary
2. Legal Issues
3. Court's Reasoning
4. Judgment/Ruling
5. Significance and Impact
6. Related Cases
7. Current Relevance`;

        return await this.chat(prompt);
    }

    /**
     * Summarize a legal text
     * @param {string} text - Text to summarize
     * @param {string} length - 'short', 'medium', or 'detailed'
     * @returns {Promise<string>} - Summary
     */
    async summarize(text, length = 'medium') {
        const lengthInstructions = {
            short: 'Provide a concise 2-3 sentence summary.',
            medium: 'Provide a comprehensive summary in 1-2 paragraphs.',
            detailed: 'Provide a detailed summary covering all key points.'
        };

        const prompt = `${lengthInstructions[length] || lengthInstructions.medium}

Text to summarize:
${text}`;

        return await this.chat(prompt);
    }

    /**
     * Translate legal text to Hindi or other languages
     * @param {string} text - Text to translate
     * @param {string} targetLang - Target language
     * @returns {Promise<string>} - Translated text
     */
    async translate(text, targetLang = 'Hindi') {
        const prompt = `Translate the following legal text to ${targetLang}. Maintain legal terminology accuracy:

${text}`;

        return await this.chat(prompt);
    }

    /**
     * Format the AI response with proper HTML
     * @param {string} response - Raw AI response
     * @returns {string} - Formatted HTML response
     */
    formatResponse(response) {
        // Convert markdown-style formatting to HTML
        let formatted = response
            // Code blocks (must be first to prevent interference)
            .replace(/```(\w+)?\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>')
            .replace(/`([^`]+)`/g, '<code>$1</code>')
            // Headers
            .replace(/^#### (.*$)/gim, '<h5>$1</h5>')
            .replace(/^### (.*$)/gim, '<h4>$1</h4>')
            .replace(/^## (.*$)/gim, '<h4>$1</h4>')
            .replace(/^# (.*$)/gim, '<h4>$1</h4>')
            // Bold
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            // Italic
            .replace(/\*(.*?)\*/g, '<em>$1</em>')
            // Links
            .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" class="citation-link">$1</a>')
            // Unordered lists
            .replace(/^\* (.*$)/gim, '<li>$1</li>')
            .replace(/^- (.*$)/gim, '<li>$1</li>')
            // Ordered lists
            .replace(/^\d+\. (.*$)/gim, '<li>$1</li>')
            // Horizontal rules
            .replace(/^---$/gim, '<hr>')
            // Paragraphs (double newlines)
            .replace(/\n\n/g, '</p><p>')
            // Line breaks (single newlines, but not in lists)
            .replace(/\n/g, '<br>');

        // Wrap consecutive list items in ul/ol tags
        formatted = formatted.replace(/(<li>.*?<\/li>)+/gs, '<ul>$&</ul>');

        // Clean up nested list issues
        formatted = formatted.replace(/<\/ul><br><ul>/g, '');
        formatted = formatted.replace(/<br><ul>/g, '<ul>');
        formatted = formatted.replace(/<\/ul><br>/g, '</ul>');

        // Wrap in paragraph tags if not already wrapped
        if (!formatted.startsWith('<')) {
            formatted = '<p>' + formatted + '</p>';
        }

        // Clean up empty paragraphs
        formatted = formatted.replace(/<p><\/p>/g, '');
        formatted = formatted.replace(/<p><br><\/p>/g, '');

        return formatted;
    }

    /**
     * Get demo response when API is not configured
     * @param {string} userMessage - User's message
     * @returns {string} - Demo response
     */
    getDemoResponse(userMessage) {
        const lowerMessage = userMessage.toLowerCase();

        const responses = {
            'basic structure': `<h4>Basic Structure Doctrine</h4>
                <p>The Basic Structure Doctrine was established by the Supreme Court of India in <strong>Kesavananda Bharati v. State of Kerala (1973)</strong>. It holds that certain fundamental features of the Constitution cannot be altered by Parliament through amendments.</p>
                <h4>Key Components:</h4>
                <ul>
                    <li>Supremacy of the Constitution</li>
                    <li>Republican and Democratic form of Government</li>
                    <li>Secular character of the Constitution</li>
                    <li>Separation of powers</li>
                    <li>Federal character</li>
                    <li>Judicial Review</li>
                </ul>
                <p><em>Note: This is a demo response. Configure your Gemini API key for full AI functionality.</em></p>`,

            'section 302': `<h4>IPC Section 302 - Murder</h4>
                <p>Section 302 prescribes punishment for murder.</p>
                <h4>Essential Elements:</h4>
                <ul>
                    <li><strong>Actus Reus:</strong> Causing death of the victim</li>
                    <li><strong>Mens Rea:</strong> Intention or knowledge to cause death</li>
                    <li><strong>Causation:</strong> Direct link between act and death</li>
                </ul>
                <h4>Punishment:</h4>
                <p>Death or imprisonment for life, and fine.</p>
                <p><em>Note: This is a demo response. Configure your Gemini API key for full AI functionality.</em></p>`,

            'article 21': `<h4>Article 21 - Right to Life and Personal Liberty</h4>
                <p>Article 21 states: "No person shall be deprived of his life or personal liberty except according to procedure established by law."</p>
                <h4>Expanded Scope includes:</h4>
                <ul>
                    <li>Right to livelihood</li>
                    <li>Right to privacy</li>
                    <li>Right to health</li>
                    <li>Right to education</li>
                    <li>Right to shelter</li>
                    <li>Right to speedy trial</li>
                </ul>
                <p><em>Note: This is a demo response. Configure your Gemini API key for full AI functionality.</em></p>`,

            'default': `<p>I understand your legal query regarding: <strong>"${userMessage}"</strong></p>
                <p>I can help you with:</p>
                <ul>
                    <li>Constitutional Law and Fundamental Rights</li>
                    <li>Criminal Law (IPC, CrPC)</li>
                    <li>Civil Law and Procedures</li>
                    <li>Contract and Commercial Law</li>
                    <li>Motor Accident Claims</li>
                    <li>Legal Document Drafting</li>
                </ul>
                <p><strong>To enable full AI functionality:</strong></p>
                <ol>
                    <li>Get a free Gemini API key from <a href="https://makersuite.google.com/app/apikey" target="_blank">Google AI Studio</a></li>
                    <li>Add your key to <code>config.js</code></li>
                    <li>Refresh the page</li>
                </ol>
                <p><em>This is a demo response. Full AI responses will provide detailed legal analysis, case citations, and practical advice.</em></p>`
        };

        // Find matching response
        for (const [key, value] of Object.entries(responses)) {
            if (key !== 'default' && lowerMessage.includes(key)) {
                return value;
            }
        }

        return responses.default;
    }

    /**
     * Clear conversation history
     */
    clearHistory() {
        this.conversationHistory = [];
    }

    /**
     * Get conversation history
     * @returns {Array} - Conversation history
     */
    getHistory() {
        return this.conversationHistory;
    }

    /**
     * Check if the API is properly configured
     * @returns {boolean}
     */
    isConfigured() {
        return CONFIG.isGeminiConfigured();
    }

    /**
     * Get the current model being used
     * @returns {string}
     */
    getModel() {
        return this.model;
    }
}

// Create global instance
window.aiService = new AIService();
