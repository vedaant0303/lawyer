/**
 * Sambidhan AI - News Service
 * Fetches real legal news from various sources
 */

class NewsService {
    constructor() {
        this.newsApiKey = CONFIG.NEWS_API_KEY;
        this.newsApiUrl = CONFIG.NEWS_API_URL;
        this.cachedNews = null;
        this.cacheExpiry = null;
        this.CACHE_DURATION = 30 * 60 * 1000; // 30 minutes
    }

    /**
     * Fetch legal news
     * @param {string} category - News category (general, supreme-court, high-court, legislation)
     * @param {number} limit - Number of articles to fetch
     * @returns {Promise<Array>}
     */
    async fetchNews(category = 'general', limit = 10) {
        // Check cache first
        if (this.cachedNews && this.cacheExpiry && Date.now() < this.cacheExpiry) {
            return this.filterByCategory(this.cachedNews, category, limit);
        }

        // Try to use Legal Data Service for real news scraping
        if (window.legalDataService) {
            try {
                console.log('Fetching real legal news from Live Law, Bar & Bench, SC Observer...');
                const realNews = await window.legalDataService.fetchAllNews(limit);

                if (realNews && realNews.length > 0) {
                    this.cachedNews = realNews;
                    this.cacheExpiry = Date.now() + this.CACHE_DURATION;
                    return this.filterByCategory(realNews, category, limit);
                }
            } catch (error) {
                console.log('Legal Data Service error, trying News API...', error);
            }
        }

        // If News API is configured, use it
        if (CONFIG.isNewsConfigured()) {
            try {
                const query = this.getQueryForCategory(category);
                const response = await fetch(
                    `${this.newsApiUrl}?q=${encodeURIComponent(query)}&language=en&sortBy=publishedAt&pageSize=${limit * 2}&apiKey=${this.newsApiKey}`
                );

                if (response.ok) {
                    const data = await response.json();
                    this.cachedNews = data.articles || [];
                    this.cacheExpiry = Date.now() + this.CACHE_DURATION;
                    return this.formatNews(this.cachedNews.slice(0, limit));
                }
            } catch (error) {
                console.error('News API error:', error);
            }
        }

        // Fallback to demo news
        return this.getDemoNews(category, limit);
    }

    /**
     * Get search query for category
     * @param {string} category
     * @returns {string}
     */
    getQueryForCategory(category) {
        const queries = {
            'general': 'Indian law legal court judgment',
            'supreme-court': 'Supreme Court India judgment ruling',
            'high-court': 'High Court India verdict ruling',
            'legislation': 'India bill legislation parliament law',
            'criminal': 'Indian criminal law IPC case verdict',
            'civil': 'Indian civil law case judgment',
            'constitutional': 'Indian constitution fundamental rights'
        };
        return queries[category] || queries.general;
    }

    /**
     * Format news articles
     * @param {Array} articles
     * @returns {Array}
     */
    formatNews(articles) {
        return articles.map(article => ({
            id: this.generateId(),
            title: article.title,
            description: article.description,
            source: article.source?.name || 'Unknown',
            author: article.author || 'Staff Reporter',
            url: article.url,
            imageUrl: article.urlToImage,
            publishedAt: new Date(article.publishedAt),
            category: this.detectCategory(article.title + ' ' + article.description)
        }));
    }

    /**
     * Detect category from content
     * @param {string} content
     * @returns {string}
     */
    detectCategory(content) {
        const lowerContent = content.toLowerCase();
        if (lowerContent.includes('supreme court')) return 'Supreme Court';
        if (lowerContent.includes('high court')) return 'High Court';
        if (lowerContent.includes('parliament') || lowerContent.includes('bill')) return 'Legislation';
        if (lowerContent.includes('criminal') || lowerContent.includes('ipc')) return 'Criminal Law';
        if (lowerContent.includes('constitution')) return 'Constitutional';
        return 'Legal News';
    }

    /**
     * Filter cached news by category
     * @param {Array} news
     * @param {string} category
     * @param {number} limit
     * @returns {Array}
     */
    filterByCategory(news, category, limit) {
        if (category === 'general') {
            return this.formatNews(news.slice(0, limit));
        }
        // Filter by category-related keywords
        const filtered = news.filter(article => {
            const content = (article.title + ' ' + article.description).toLowerCase();
            return content.includes(category.toLowerCase().replace('-', ' '));
        });
        return this.formatNews(filtered.slice(0, limit));
    }

    /**
     * Generate unique ID
     * @returns {string}
     */
    generateId() {
        return 'news_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    }

    /**
     * Get demo news articles
     * @param {string} category
     * @param {number} limit
     * @returns {Array}
     */
    getDemoNews(category = 'general', limit = 10) {
        const demoNews = [
            {
                id: 'demo_1',
                title: 'Supreme Court upholds validity of electoral bonds disclosure order',
                description: 'In a landmark judgment, the Supreme Court has upheld the requirement for disclosure of electoral bond purchasers, stating that transparency in political funding is essential for democracy.',
                source: 'Legal Times India',
                author: 'Priya Sharma',
                url: '#',
                imageUrl: 'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?w=400',
                publishedAt: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago
                category: 'Supreme Court'
            },
            {
                id: 'demo_2',
                title: 'New Digital Personal Data Protection Rules notified by Government',
                description: 'The Ministry of Electronics and IT has notified the Digital Personal Data Protection Rules 2024, setting comprehensive guidelines for data handling by companies.',
                source: 'Law & Technology',
                author: 'Rahul Kumar',
                url: '#',
                imageUrl: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=400',
                publishedAt: new Date(Date.now() - 24 * 60 * 60 * 1000), // Yesterday
                category: 'Legislation'
            },
            {
                id: 'demo_3',
                title: 'Delhi High Court issues guidelines on bail in economic offences',
                description: 'The Delhi High Court has laid down comprehensive guidelines for considering bail applications in economic offences, emphasizing the need to balance liberty with investigation requirements.',
                source: 'Court Reporter',
                author: 'Anjali Verma',
                url: '#',
                imageUrl: 'https://images.unsplash.com/photo-1589994965851-a8f479c573a9?w=400',
                publishedAt: new Date(Date.now() - 48 * 60 * 60 * 1000), // 2 days ago
                category: 'High Court'
            },
            {
                id: 'demo_4',
                title: 'Supreme Court clarifies scope of Article 21 in environmental matters',
                description: 'In a significant ruling, the Supreme Court has expanded the interpretation of Right to Life under Article 21 to include the right to a clean and healthy environment.',
                source: 'Environment Law Journal',
                author: 'Dr. Meena Iyer',
                url: '#',
                imageUrl: 'https://images.unsplash.com/photo-1532601224476-15c79f2f7a51?w=400',
                publishedAt: new Date(Date.now() - 72 * 60 * 60 * 1000), // 3 days ago
                category: 'Constitutional'
            },
            {
                id: 'demo_5',
                title: 'Parliament passes amendments to Arbitration and Conciliation Act',
                description: 'The Lok Sabha has passed key amendments to the Arbitration and Conciliation Act aimed at making India a hub for international commercial arbitration.',
                source: 'Parliament Watch',
                author: 'Suresh Menon',
                url: '#',
                imageUrl: 'https://images.unsplash.com/photo-1529107386315-e1a2ed48a620?w=400',
                publishedAt: new Date(Date.now() - 96 * 60 * 60 * 1000), // 4 days ago
                category: 'Legislation'
            },
            {
                id: 'demo_6',
                title: 'NCLT orders insolvency proceedings against major real estate company',
                description: 'The National Company Law Tribunal has admitted an insolvency petition against a leading real estate developer, marking one of the largest cases under IBC.',
                source: 'Business Law Today',
                author: 'Karan Singh',
                url: '#',
                imageUrl: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=400',
                publishedAt: new Date(Date.now() - 120 * 60 * 60 * 1000), // 5 days ago
                category: 'Corporate Law'
            },
            {
                id: 'demo_7',
                title: 'Supreme Court sets new precedent on motor accident compensation',
                description: 'A five-judge Constitution Bench has enhanced the multiplier for calculating compensation in motor accident cases, bringing relief to thousands of claimants.',
                source: 'Motor Accident Claims Tribunal',
                author: 'Justice Watch',
                url: '#',
                imageUrl: 'https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?w=400',
                publishedAt: new Date(Date.now() - 144 * 60 * 60 * 1000), // 6 days ago
                category: 'Supreme Court'
            },
            {
                id: 'demo_8',
                title: 'Bar Council of India announces new rules for legal education',
                description: 'The BCI has introduced sweeping reforms in legal education, including mandatory internships and skills-based curriculum for law students.',
                source: 'Legal Education Today',
                author: 'Prof. Ramesh Gupta',
                url: '#',
                imageUrl: 'https://images.unsplash.com/photo-1524178232363-1fb2b075b655?w=400',
                publishedAt: new Date(Date.now() - 168 * 60 * 60 * 1000), // 7 days ago
                category: 'Legal News'
            }
        ];

        // Filter by category if needed
        let filtered = demoNews;
        if (category !== 'general') {
            filtered = demoNews.filter(news =>
                news.category.toLowerCase().includes(category.toLowerCase().replace('-', ' '))
            );
        }

        return filtered.slice(0, limit);
    }

    /**
     * Format relative time
     * @param {Date} date
     * @returns {string}
     */
    formatRelativeTime(date) {
        const now = new Date();
        const diffMs = now - date;
        const diffMins = Math.floor(diffMs / (1000 * 60));
        const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

        if (diffMins < 60) return `${diffMins} minutes ago`;
        if (diffHours < 24) return `${diffHours} hours ago`;
        if (diffDays === 1) return 'Yesterday';
        if (diffDays < 7) return `${diffDays} days ago`;
        return date.toLocaleDateString();
    }
}

// Create global instance
window.newsService = new NewsService();
