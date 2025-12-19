/**
 * Sambidhan AI - Database Service
 * Handles all Supabase database operations
 */

class DatabaseService {
    constructor() {
        this.supabase = null;
        this.initialized = false;
        this.init();
    }

    /**
     * Initialize Supabase client
     */
    init() {
        if (window.supabase && window.supabase.createClient) {
            this.supabase = window.supabase.createClient(
                CONFIG.SUPABASE_URL,
                CONFIG.SUPABASE_ANON_KEY
            );
            this.initialized = true;
            console.log('Database service initialized');
        } else {
            console.warn('Supabase library not loaded');
        }
    }

    /**
     * Get current user
     * @returns {Promise<object|null>} - Current user or null
     */
    async getCurrentUser() {
        // Check for demo mode first
        const isDemoMode = localStorage.getItem('is_demo_mode') === 'true';
        const demoUser = localStorage.getItem('demo_user');

        if (isDemoMode && demoUser) {
            return JSON.parse(demoUser);
        }

        if (!this.supabase) return null;

        const { data: { session } } = await this.supabase.auth.getSession();
        return session?.user || null;
    }

    /**
     * Check if user is authenticated
     * @returns {Promise<boolean>}
     */
    async isAuthenticated() {
        const user = await this.getCurrentUser();
        return !!user;
    }

    // ==========================================
    // SEARCH HISTORY
    // ==========================================

    /**
     * Save a search to history
     * @param {string} query - Search query
     * @param {number} resultsCount - Number of results
     * @returns {Promise<object>}
     */
    async saveSearch(query, resultsCount = 0) {
        const user = await this.getCurrentUser();
        if (!user) return null;

        const searchData = {
            user_id: user.id,
            query: query,
            results_count: resultsCount,
            created_at: new Date().toISOString()
        };

        // For demo mode, save to localStorage
        if (localStorage.getItem('is_demo_mode') === 'true') {
            const searches = JSON.parse(localStorage.getItem('search_history') || '[]');
            searches.unshift(searchData);
            localStorage.setItem('search_history', JSON.stringify(searches.slice(0, 50)));
            return searchData;
        }

        // For real users, save to Supabase
        if (!this.supabase) return null;

        const { data, error } = await this.supabase
            .from('search_history')
            .insert(searchData)
            .select()
            .single();

        if (error) {
            console.error('Error saving search:', error);
            return null;
        }

        return data;
    }

    /**
     * Get user's search history
     * @param {number} limit - Number of results to return
     * @returns {Promise<Array>}
     */
    async getSearchHistory(limit = 10) {
        const user = await this.getCurrentUser();
        if (!user) return [];

        // For demo mode
        if (localStorage.getItem('is_demo_mode') === 'true') {
            const searches = JSON.parse(localStorage.getItem('search_history') || '[]');
            return searches.slice(0, limit);
        }

        if (!this.supabase) return [];

        const { data, error } = await this.supabase
            .from('search_history')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(limit);

        if (error) {
            console.error('Error fetching search history:', error);
            return [];
        }

        return data || [];
    }

    // ==========================================
    // RECENTLY VIEWED
    // ==========================================

    /**
     * Save a recently viewed item
     * @param {object} item - Item viewed
     * @returns {Promise<object>}
     */
    async saveRecentlyViewed(item) {
        const user = await this.getCurrentUser();
        if (!user) return null;

        const viewData = {
            user_id: user.id,
            title: item.title,
            citation: item.citation || '',
            item_type: item.type || 'judgment',
            viewed_at: new Date().toISOString()
        };

        // For demo mode
        if (localStorage.getItem('is_demo_mode') === 'true') {
            const history = JSON.parse(localStorage.getItem('recently_viewed') || '[]');
            // Remove if already exists to move to top
            const filtered = history.filter(h => h.title !== item.title);
            filtered.unshift(viewData);
            localStorage.setItem('recently_viewed', JSON.stringify(filtered.slice(0, 20)));
            return viewData;
        }

        if (!this.supabase) return null;

        const { data, error } = await this.supabase
            .from('recently_viewed')
            .insert(viewData)
            .select()
            .single();

        return data;
    }

    /**
     * Get recently viewed items
     * @param {number} limit
     * @returns {Promise<Array>}
     */
    async getRecentlyViewed(limit = 10) {
        const user = await this.getCurrentUser();
        if (!user) return [];

        if (localStorage.getItem('is_demo_mode') === 'true') {
            const history = JSON.parse(localStorage.getItem('recently_viewed') || '[]');
            return history.slice(0, limit);
        }

        if (!this.supabase) return [];

        const { data, error } = await this.supabase
            .from('recently_viewed')
            .select('*')
            .eq('user_id', user.id)
            .order('viewed_at', { ascending: false })
            .limit(limit);

        return data || [];
    }

    // ==========================================
    // BOOKMARKS
    // ==========================================

    /**
     * Save a bookmark
     * @param {object} item - Item to bookmark
     * @returns {Promise<object>}
     */
    async saveBookmark(item) {
        const user = await this.getCurrentUser();
        if (!user) return null;

        const bookmarkData = {
            user_id: user.id,
            item_type: item.type, // 'judgment', 'act', 'section'
            title: item.title,
            citation: item.citation || '',
            url: item.url || '',
            notes: item.notes || '',
            created_at: new Date().toISOString()
        };

        // For demo mode
        if (localStorage.getItem('is_demo_mode') === 'true') {
            const bookmarks = JSON.parse(localStorage.getItem('bookmarks') || '[]');
            bookmarkData.id = Date.now().toString();
            bookmarks.unshift(bookmarkData);
            localStorage.setItem('bookmarks', JSON.stringify(bookmarks));
            return bookmarkData;
        }

        if (!this.supabase) return null;

        const { data, error } = await this.supabase
            .from('bookmarks')
            .insert(bookmarkData)
            .select()
            .single();

        if (error) {
            console.error('Error saving bookmark:', error);
            return null;
        }

        return data;
    }

    /**
     * Get user's bookmarks
     * @param {number} limit - Number of results
     * @returns {Promise<Array>}
     */
    async getBookmarks(limit = 20) {
        const user = await this.getCurrentUser();
        if (!user) return [];

        // For demo mode
        if (localStorage.getItem('is_demo_mode') === 'true') {
            const bookmarks = JSON.parse(localStorage.getItem('bookmarks') || '[]');
            return bookmarks.slice(0, limit);
        }

        if (!this.supabase) return [];

        const { data, error } = await this.supabase
            .from('bookmarks')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(limit);

        if (error) {
            console.error('Error fetching bookmarks:', error);
            return [];
        }

        return data || [];
    }

    /**
     * Delete a bookmark
     * @param {string} bookmarkId - Bookmark ID
     * @returns {Promise<boolean>}
     */
    async deleteBookmark(bookmarkId) {
        // For demo mode
        if (localStorage.getItem('is_demo_mode') === 'true') {
            const bookmarks = JSON.parse(localStorage.getItem('bookmarks') || '[]');
            const filtered = bookmarks.filter(b => b.id !== bookmarkId);
            localStorage.setItem('bookmarks', JSON.stringify(filtered));
            return true;
        }

        if (!this.supabase) return false;

        const { error } = await this.supabase
            .from('bookmarks')
            .delete()
            .eq('id', bookmarkId);

        return !error;
    }

    // ==========================================
    // CHAT HISTORY
    // ==========================================

    /**
     * Save a chat message
     * @param {object} message - Message object
     * @returns {Promise<object>}
     */
    async saveChatMessage(message) {
        const user = await this.getCurrentUser();
        if (!user) return null;

        const chatData = {
            user_id: user.id,
            role: message.role, // 'user' or 'assistant'
            content: message.content,
            session_id: message.sessionId || this.getChatSessionId(),
            created_at: new Date().toISOString()
        };

        // For demo mode
        if (localStorage.getItem('is_demo_mode') === 'true') {
            const chats = JSON.parse(localStorage.getItem('chat_history') || '[]');
            chatData.id = Date.now().toString();
            chats.push(chatData);
            localStorage.setItem('chat_history', JSON.stringify(chats.slice(-200)));
            return chatData;
        }

        if (!this.supabase) return null;

        const { data, error } = await this.supabase
            .from('chat_history')
            .insert(chatData)
            .select()
            .single();

        if (error) {
            console.error('Error saving chat:', error);
            return null;
        }

        return data;
    }

    /**
     * Get chat history for current session
     * @param {string} sessionId - Session ID
     * @returns {Promise<Array>}
     */
    async getChatHistory(sessionId = null) {
        const user = await this.getCurrentUser();
        if (!user) return [];

        const sid = sessionId || this.getChatSessionId();

        // For demo mode
        if (localStorage.getItem('is_demo_mode') === 'true') {
            const chats = JSON.parse(localStorage.getItem('chat_history') || '[]');
            return chats.filter(c => c.session_id === sid);
        }

        if (!this.supabase) return [];

        const { data, error } = await this.supabase
            .from('chat_history')
            .select('*')
            .eq('user_id', user.id)
            .eq('session_id', sid)
            .order('created_at', { ascending: true });

        if (error) {
            console.error('Error fetching chat history:', error);
            return [];
        }

        return data || [];
    }

    /**
     * Get or create chat session ID
     * @returns {string}
     */
    getChatSessionId() {
        let sessionId = sessionStorage.getItem('chat_session_id');
        if (!sessionId) {
            sessionId = 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
            sessionStorage.setItem('chat_session_id', sessionId);
        }
        return sessionId;
    }

    /**
     * Start a new chat session
     * @returns {string} - New session ID
     */
    newChatSession() {
        const sessionId = 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        sessionStorage.setItem('chat_session_id', sessionId);
        return sessionId;
    }

    // ==========================================
    // ANALYTICS
    // ==========================================

    /**
     * Log an analytics event
     * @param {string} eventType - Type of event
     * @param {object} eventData - Event data
     */
    async logEvent(eventType, eventData = {}) {
        const user = await this.getCurrentUser();

        const event = {
            user_id: user?.id || 'anonymous',
            event_type: eventType,
            event_data: eventData,
            page_url: window.location.href,
            timestamp: new Date().toISOString()
        };

        // For demo mode, log to localStorage
        if (localStorage.getItem('is_demo_mode') === 'true') {
            const events = JSON.parse(localStorage.getItem('analytics_events') || '[]');
            events.push(event);
            localStorage.setItem('analytics_events', JSON.stringify(events.slice(-500)));
            return;
        }

        if (!this.supabase) return;

        await this.supabase
            .from('analytics_events')
            .insert(event);
    }

    /**
     * Get user statistics
     * @returns {Promise<object>}
     */
    async getUserStats() {
        const user = await this.getCurrentUser();
        if (!user) return this.getDefaultStats();

        // For demo mode
        if (localStorage.getItem('is_demo_mode') === 'true') {
            const searches = JSON.parse(localStorage.getItem('search_history') || '[]');
            const bookmarks = JSON.parse(localStorage.getItem('bookmarks') || '[]');
            const chats = JSON.parse(localStorage.getItem('chat_history') || '[]');

            return {
                searchesThisMonth: searches.length,
                totalBookmarks: bookmarks.length,
                aiQueriesAvailable: '∞',
                documentsAnalyzed: Math.floor(Math.random() * 20)
            };
        }

        // For real users, fetch from database
        // This would need actual table queries
        return this.getDefaultStats();
    }

    getDefaultStats() {
        return {
            searchesThisMonth: 0,
            totalBookmarks: 0,
            aiQueriesAvailable: '∞',
            documentsAnalyzed: 0
        };
    }

    // ==========================================
    // LEGAL DATABASE SEARCH
    // ==========================================

    /**
     * Search legal database (demo implementation)
     * @param {string} query - Search query
     * @param {object} filters - Search filters
     * @returns {Promise<Array>}
     */
    async searchLegalDatabase(query, filters = {}) {
        // Log the search
        await this.saveSearch(query, 0);
        await this.logEvent('search', { query, filters });

        // Demo search results - in production, this would query a real legal database
        const demoResults = [
            {
                id: '1',
                type: 'judgment',
                title: 'Kesavananda Bharati v. State of Kerala',
                citation: 'AIR 1973 SC 1461',
                court: 'Supreme Court of India',
                date: '1973-04-24',
                summary: 'Landmark case establishing the Basic Structure Doctrine of the Indian Constitution.',
                relevance: 0.95
            },
            {
                id: '2',
                type: 'judgment',
                title: 'Maneka Gandhi v. Union of India',
                citation: 'AIR 1978 SC 597',
                court: 'Supreme Court of India',
                date: '1978-01-25',
                summary: 'Expanded the scope of Article 21 to include right to live with dignity.',
                relevance: 0.88
            },
            {
                id: '3',
                type: 'act',
                title: 'Indian Penal Code, 1860',
                citation: 'Act 45 of 1860',
                court: 'Central Legislation',
                date: '1860-10-06',
                summary: 'The main criminal code of India covering all substantive aspects of criminal law.',
                relevance: 0.82
            },
            {
                id: '4',
                type: 'judgment',
                title: 'Vishaka v. State of Rajasthan',
                citation: 'AIR 1997 SC 3011',
                court: 'Supreme Court of India',
                date: '1997-08-13',
                summary: 'Guidelines for prevention of sexual harassment at workplaces.',
                relevance: 0.75
            }
        ];

        // Filter results based on query
        const filtered = demoResults.filter(r => {
            const searchText = `${r.title} ${r.summary} ${r.citation}`.toLowerCase();
            return searchText.includes(query.toLowerCase());
        });

        return filtered.length > 0 ? filtered : demoResults;
    }
}

// Create global instance
window.dbService = new DatabaseService();
