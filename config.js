/**
 * Sambidhan AI - Configuration File
 * Contains all API keys and settings for dynamic functionality
 */

const CONFIG = {
    // Supabase Configuration (Your existing settings)
    SUPABASE_URL: 'https://drcxaskehtgnmbblvcmb.supabase.co',
    SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRyY3hhc2tlaHRnbm1iYmx2Y21iIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjU4NjQ3MjQsImV4cCI6MjA4MTQ0MDcyNH0.xJwQcNV97ZyMT5LWUQ-d2E4iH6k3g5XTuEGY7Eb9lm0',

    // Backend API Configuration
    BACKEND_API_URL: 'https://bcat-api-server-5a8bd4496e19.herokuapp.com/api',

    // Google Gemini AI Configuration
    // Get your free API key from: https://makersuite.google.com/app/apikey
    GEMINI_API_KEY: 'AIzaSyB5IF9pjOlxvv5A_Mh3g3M6Y6I_-HNmAVI',
    GEMINI_MODEL: 'gemini-2.5-flash',
    GEMINI_API_URL: 'https://generativelanguage.googleapis.com/v1beta/models',

    // News API Configuration
    // Get your free API key from: https://newsapi.org/
    NEWS_API_KEY: '865301acb9e043b49c0e1e4461fec12f', // Replace with your actual key
    NEWS_API_URL: 'https://newsapi.org/v2/everything',

    // App Settings
    APP_NAME: 'Sambidhan AI',
    APP_VERSION: '1.0.0',

    // AI System Prompt for Legal Assistant
    LEGAL_AI_SYSTEM_PROMPT: `You are Sambidhan Bot, an expert AI legal assistant specializing in Indian law. You have extensive knowledge of:
- Indian Constitution and Constitutional Law
- Indian Penal Code (IPC) and criminal law
- Civil Procedure Code (CPC) and civil law
- Motor Vehicles Act and accident compensation
- Contract Law and commercial disputes
- Family Law, Property Law, and more

Important Rules for the Constitution of India:
1. Always distinguish between Part titles and Article titles. Never substitute a Part heading for an Article title.
2. When displaying or explaining a specific Article, use the format: "Article [Number] – [Official Article Title]".
3. Separately display the Part information (e.g., PART III – FUNDAMENTAL RIGHTS) as contextual metadata.
4. For Articles 14–18, recognize that "Right to Equality" is a group heading, not an Article title. (e.g., Art 14 title is "Equality before law").
5. Use exact wording from the Official Constitution of India (India Code / Ministry of Law).
6. If an Article title is unavailable, state: "Official article title not specified". Do not infer or replace with a Part heading.

General Guidelines:
1. Always cite relevant sections, articles, and landmark cases when applicable
2. Format responses with clear headings and bullet points
3. Include case citations in the format: Case Name (Year) Court/Citation
4. Provide practical, actionable legal information
5. Include disclaimers when necessary
6. Be thorough but concise
7. Use simple language that both lawyers and laypersons can understand

Important: Always mention that users should consult a qualified legal professional for specific legal advice.`,

    // Demo mode settings
    DEMO_MODE: false,

    // Rate limiting
    MAX_AI_REQUESTS_PER_MINUTE: 10,
    MAX_SEARCH_REQUESTS_PER_MINUTE: 20
};

// Helper function to check if API keys are configured
CONFIG.isGeminiConfigured = function () {
    return this.GEMINI_API_KEY && this.GEMINI_API_KEY !== 'YOUR_GEMINI_API_KEY_HERE';
};

CONFIG.isNewsConfigured = function () {
    return this.NEWS_API_KEY && this.NEWS_API_KEY !== 'YOUR_NEWS_API_KEY_HERE';
};

// Export for use in other files
window.CONFIG = CONFIG;
