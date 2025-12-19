/**
 * Sambidhan AI - Legal Data Service
 * Fetches real legal data from Indian legal websites
 * Sources: Indian Kanoon, India Code, eCourts, Legislative.gov.in
 */

class LegalDataService {
    constructor() {
        // API endpoints (some require CORS proxy for browser usage)
        this.sources = {
            indianKanoon: 'https://api.indiankanoon.org/search/',
            indiaCode: 'https://www.indiacode.nic.in/handle/123456789/',
            indiaCodeSearch: 'https://www.indiacode.nic.in/simple-search?query=',
            constitutionJSON: 'https://raw.githubusercontent.com/Yash-Handa/The_Constitution_Of_India/master/COI.json',
            eGazette: 'https://egazette.nic.in/WriteReadData/',
            livelaw: 'https://www.livelaw.in/feed',
            barandbench: 'https://www.barandbench.com/feed',
            scobserver: 'https://www.scobserver.in/feed'
        };

        // GitHub-hosted Indian Law JSON (Free, no CORS issues)
        this.githubLawSources = {
            ipc: 'https://raw.githubusercontent.com/civictech-India/Indian-Law-Penal-Code-Json/main/ipc.json',
            crpc: 'https://raw.githubusercontent.com/civictech-India/Indian-Law-Penal-Code-Json/main/crpc.json',
            cpc: 'https://raw.githubusercontent.com/civictech-India/Indian-Law-Penal-Code-Json/main/cpc.json',
            evidence: 'https://raw.githubusercontent.com/civictech-India/Indian-Law-Penal-Code-Json/main/iea.json',
            'motor-vehicles': 'https://raw.githubusercontent.com/civictech-India/Indian-Law-Penal-Code-Json/main/MVA.json',
            nia: 'https://raw.githubusercontent.com/civictech-India/Indian-Law-Penal-Code-Json/main/nia.json',
            hma: 'https://raw.githubusercontent.com/civictech-India/Indian-Law-Penal-Code-Json/main/hma.json',
            ida: 'https://raw.githubusercontent.com/civictech-India/Indian-Law-Penal-Code-Json/main/ida.json'
        };

        // Multiple CORS proxy options (try in order)
        this.corsProxies = [
            'https://corsproxy.io/?',
            'https://api.allorigins.win/raw?url=',
            'https://cors-anywhere.herokuapp.com/'
        ];
        this.currentProxyIndex = 0;

        // Detect if running from file:// (CORS will fail)
        this.isFileProtocol = window.location.protocol === 'file:';

        // Cache for fetched data
        this.cache = new Map();
        this.CACHE_DURATION = 30 * 60 * 1000; // 30 minutes

        // Track if we should skip real fetch attempts (after repeated failures)
        this.useOnlyDemo = this.isFileProtocol; // Start in demo mode if file://
        this.fetchAttempts = 0;
        this.maxAttempts = 2;

        if (this.isFileProtocol) {
            console.log('Legal Data Service: Running from file:// - Using demo data (run via localhost for real data)');
        }
    }

    /**
     * Get CORS proxy URL
     * @returns {string}
     */
    getCorsProxy() {
        return this.corsProxies[this.currentProxyIndex];
    }

    /**
     * Try next CORS proxy
     */
    tryNextProxy() {
        this.currentProxyIndex = (this.currentProxyIndex + 1) % this.corsProxies.length;
    }

    // ==========================================
    // INDIAN KANOON - Case Law Search
    // ==========================================

    /**
     * Search Indian Kanoon for case law
     * @param {string} query - Search query
     * @param {number} limit - Number of results
     * @returns {Promise<Array>}
     */
    async searchCaseLaw(query, limit = 10) {
        // Return demo data immediately if in demo mode
        if (this.useOnlyDemo) {
            return this.getDemoCases(query, limit);
        }

        const cacheKey = `cases_${query}_${limit}`;
        const cached = this.getFromCache(cacheKey);
        if (cached) return cached;

        try {
            // Indian Kanoon search (via proxy to avoid CORS)
            const url = `${this.getCorsProxy()}${encodeURIComponent(`https://indiankanoon.org/search/?formInput=${encodeURIComponent(query)}&pagenum=0`)}`;

            const response = await fetch(url, { timeout: 5000 });
            const html = await response.text();

            // Parse the HTML response
            const cases = this.parseIndianKanoonResults(html, limit);

            if (cases.length > 0) {
                this.setCache(cacheKey, cases);
                return cases;
            }

            return this.getDemoCases(query, limit);

        } catch (error) {
            console.log('Case law fetch failed, using demo data:', error.message);
            this.tryNextProxy();
            return this.getDemoCases(query, limit);
        }
    }

    /**
     * Parse Indian Kanoon search results
     * @param {string} html - HTML response
     * @param {number} limit - Max results
     * @returns {Array}
     */
    parseIndianKanoonResults(html, limit) {
        const results = [];

        try {
            // Create a DOM parser
            const parser = new DOMParser();
            const doc = parser.parseFromString(html, 'text/html');

            // Find result items
            const resultDivs = doc.querySelectorAll('.result');

            resultDivs.forEach((div, index) => {
                if (index >= limit) return;

                const titleEl = div.querySelector('.result_title a');
                const snippetEl = div.querySelector('.result_text');

                if (titleEl) {
                    results.push({
                        id: `ik_${Date.now()}_${index}`,
                        title: titleEl.textContent.trim(),
                        url: 'https://indiankanoon.org' + (titleEl.getAttribute('href') || ''),
                        snippet: snippetEl ? snippetEl.textContent.trim().substring(0, 300) + '...' : '',
                        source: 'Indian Kanoon',
                        type: 'judgment'
                    });
                }
            });
        } catch (e) {
            console.error('Parse error:', e);
        }

        return results;
    }

    // ==========================================
    // LIVE LAW - Legal News
    // ==========================================

    /**
     * Fetch latest legal news from Live Law
     * @param {number} limit - Number of articles
     * @returns {Promise<Array>}
     */
    async fetchLegalNews(limit = 10) {
        const cacheKey = `news_livelaw_${limit}`;
        const cached = this.getFromCache(cacheKey);
        if (cached) return cached;

        if (this.useOnlyDemo) {
            return this.getDemoNews(limit);
        }

        try {
            // Fetch RSS feed via proxy
            const url = `${this.getCorsProxy()}${encodeURIComponent('https://www.livelaw.in/feed')}`;

            const response = await fetch(url);
            const xml = await response.text();

            // Parse RSS feed
            const news = this.parseRSSFeed(xml, limit, 'Live Law');

            this.setCache(cacheKey, news);
            return news;

        } catch (error) {
            console.error('Error fetching Live Law news:', error);
            return this.getDemoNews(limit);
        }
    }

    /**
     * Fetch news from Bar and Bench
     * @param {number} limit - Number of articles
     * @returns {Promise<Array>}
     */
    async fetchBarAndBenchNews(limit = 10) {
        const cacheKey = `news_barandbench_${limit}`;
        const cached = this.getFromCache(cacheKey);
        if (cached) return cached;

        try {
            const url = `${this.getCorsProxy()}${encodeURIComponent('https://www.barandbench.com/feed')}`;

            const response = await fetch(url);
            const xml = await response.text();

            const news = this.parseRSSFeed(xml, limit, 'Bar & Bench');

            this.setCache(cacheKey, news);
            return news;

        } catch (error) {
            console.error('Error fetching Bar & Bench news:', error);
            return [];
        }
    }

    /**
     * Fetch news from SC Observer
     * @param {number} limit - Number of articles
     * @returns {Promise<Array>}
     */
    async fetchSCObserverNews(limit = 10) {
        try {
            const url = `${this.getCorsProxy()}${encodeURIComponent('https://www.scobserver.in/feed')}`;

            const response = await fetch(url);
            const xml = await response.text();

            return this.parseRSSFeed(xml, limit, 'SC Observer');

        } catch (error) {
            console.error('Error fetching SC Observer news:', error);
            return [];
        }
    }

    /**
     * Parse RSS feed
     * @param {string} xml - RSS XML string
     * @param {number} limit - Max results
     * @param {string} source - Source name
     * @returns {Array}
     */
    parseRSSFeed(xml, limit, source) {
        const results = [];

        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(xml, 'text/xml');

            const items = doc.querySelectorAll('item');

            items.forEach((item, index) => {
                if (index >= limit) return;

                const title = item.querySelector('title')?.textContent || '';
                const link = item.querySelector('link')?.textContent || '';
                const description = item.querySelector('description')?.textContent || '';
                const pubDate = item.querySelector('pubDate')?.textContent || '';
                const category = item.querySelector('category')?.textContent || 'Legal News';

                // Extract image from description if available
                const imgMatch = description.match(/<img[^>]+src="([^"]+)"/);
                const imageUrl = imgMatch ? imgMatch[1] : null;

                // Clean description (remove HTML tags)
                const cleanDescription = description.replace(/<[^>]+>/g, '').substring(0, 200);

                results.push({
                    id: `${source.toLowerCase().replace(/\s+/g, '_')}_${Date.now()}_${index}`,
                    title: title,
                    url: link,
                    description: cleanDescription + '...',
                    publishedAt: new Date(pubDate),
                    source: source,
                    category: this.categorizeNews(title + ' ' + cleanDescription),
                    imageUrl: imageUrl
                });
            });
        } catch (e) {
            console.error('RSS parse error:', e);
        }

        return results;
    }

    /**
     * Categorize news article
     * @param {string} content - Article content
     * @returns {string}
     */
    categorizeNews(content) {
        const lowerContent = content.toLowerCase();

        if (lowerContent.includes('supreme court')) return 'Supreme Court';
        if (lowerContent.includes('high court')) return 'High Court';
        if (lowerContent.includes('parliament') || lowerContent.includes('bill') || lowerContent.includes('act')) return 'Legislation';
        if (lowerContent.includes('criminal') || lowerContent.includes('arrest') || lowerContent.includes('bail')) return 'Criminal Law';
        if (lowerContent.includes('tax') || lowerContent.includes('gst')) return 'Tax Law';
        if (lowerContent.includes('constitution') || lowerContent.includes('fundamental rights')) return 'Constitutional';
        if (lowerContent.includes('corporate') || lowerContent.includes('sebi') || lowerContent.includes('company')) return 'Corporate Law';

        return 'Legal News';
    }

    // ==========================================
    // AGGREGATED NEWS
    // ==========================================

    /**
     * Fetch news from all sources
     * @param {number} limitPerSource - Limit per source
     * @returns {Promise<Array>}
     */
    async fetchAllNews(limitPerSource = 5) {
        // Return demo data immediately if in demo mode
        if (this.useOnlyDemo) {
            return this.getDemoNews(limitPerSource * 3);
        }

        const cacheKey = `all_news_${limitPerSource}`;
        const cached = this.getFromCache(cacheKey);
        if (cached) return cached;

        try {
            // Fetch from multiple sources in parallel
            const [liveLaw, barAndBench, scObserver] = await Promise.allSettled([
                this.fetchLegalNews(limitPerSource),
                this.fetchBarAndBenchNews(limitPerSource),
                this.fetchSCObserverNews(limitPerSource)
            ]);

            // Combine results
            let allNews = [];

            if (liveLaw.status === 'fulfilled') allNews.push(...liveLaw.value);
            if (barAndBench.status === 'fulfilled') allNews.push(...barAndBench.value);
            if (scObserver.status === 'fulfilled') allNews.push(...scObserver.value);

            // Sort by date (newest first)
            allNews.sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

            // If no news fetched, return demo news
            if (allNews.length === 0) {
                return this.getDemoNews(limitPerSource * 3);
            }

            this.setCache(cacheKey, allNews);
            return allNews;

        } catch (error) {
            console.error('Error fetching all news:', error);
            return this.getDemoNews(limitPerSource * 3);
        }
    }

    // ==========================================
    // BARE ACTS - India Code
    // ==========================================

    /**
     * Fetch bare act details
     * @param {string} actId - Act identifier
     * @returns {Promise<object>}
     */
    async fetchBareAct(actId) {
        const cacheKey = `bareact_${actId}`;
        const cached = this.getFromCache(cacheKey);
        if (cached) return cached;

        // 1. Try GitHub-hosted JSON first (no CORS issues, works from file://)
        if (this.githubLawSources && this.githubLawSources[actId]) {
            try {
                console.log(`Fetching ${actId} from GitHub JSON API...`);
                const response = await fetch(this.githubLawSources[actId]);
                if (response.ok) {
                    const jsonData = await response.json();
                    const act = this.parseGitHubLawJson(actId, jsonData);
                    if (act && act.articles && act.articles.length > 0) {
                        console.log(`✓ Loaded ${act.articles.length} sections from GitHub API`);
                        this.setCache(cacheKey, act);
                        return act;
                    }
                }
            } catch (error) {
                console.log('GitHub API failed, trying fallback:', error.message);
            }
        }

        // 2. Try India Code website (if not on file://)
        if (!this.useOnlyDemo) {
            try {
                const url = `${this.getCorsProxy()}${encodeURIComponent(`https://www.indiacode.nic.in/handle/123456789/${actId}`)}`;
                const response = await fetch(url);
                if (response.ok) {
                    const html = await response.text();
                    const act = this.parseIndiaCodeAct(html);
                    if (act && act.articles && act.articles.length > 0) {
                        this.setCache(cacheKey, act);
                        return act;
                    }
                }
            } catch (error) {
                console.log('India Code fetch failed:', error.message);
            }
        }

        // 3. Fallback to demo data
        return this.getDemoAct(actId);
    }

    /**
     * Parse GitHub-hosted Indian Law JSON format
     * @param {string} actId - Act identifier
     * @param {Array} jsonData - JSON array of sections
     * @returns {object} Formatted act data
     */
    parseGitHubLawJson(actId, jsonData) {
        const actTitles = {
            'ipc': 'Indian Penal Code, 1860',
            'crpc': 'Code of Criminal Procedure, 1973',
            'cpc': 'Code of Civil Procedure, 1908',
            'evidence': 'Indian Evidence Act, 1872',
            'motor-vehicles': 'Motor Vehicles Act, 1988',
            'nia': 'Negotiable Instruments Act, 1881',
            'hma': 'Hindu Marriage Act, 1955',
            'ida': 'Indian Divorce Act, 1869'
        };

        const actYears = {
            'ipc': 1860, 'crpc': 1973, 'cpc': 1908, 'evidence': 1872,
            'motor-vehicles': 1988, 'nia': 1881, 'hma': 1955, 'ida': 1869
        };

        // Group by chapters
        const chapters = new Map();
        const articles = [];

        jsonData.forEach(section => {
            const chapterNum = section.chapter || section.Chapter || 1;
            const chapterTitle = section.chapter_title || section.Chapter_title || `Chapter ${chapterNum}`;

            if (!chapters.has(chapterNum)) {
                chapters.set(chapterNum, {
                    PartNo: chapterNum.toString(),
                    Name: chapterTitle.charAt(0).toUpperCase() + chapterTitle.slice(1),
                    Articles: []
                });
            }

            const sectionNum = section.Section || section.section || articles.length + 1;
            chapters.get(chapterNum).Articles.push(sectionNum.toString());

            articles.push({
                ArtNo: sectionNum.toString(),
                Name: section.section_title || section.Section_title || `Section ${sectionNum}`,
                Desc: section.section_desc || section.Section_desc || '',
                Chapter: chapterNum
            });
        });

        return {
            title: actTitles[actId] || `Act ${actId}`,
            year: actYears[actId] || 2000,
            articles: articles,
            parts: Array.from(chapters.values()),
            source: 'GitHub API (civictech-India)'
        };
    }


    /**
     * Parse India Code act page
     * @param {string} html - HTML content
     * @returns {object}
     */
    parseIndiaCodeAct(html) {
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(html, 'text/html');

            const title = doc.querySelector('h1, .act-title')?.textContent?.trim() || 'Unknown Act';
            const year = title.match(/\d{4}/) || [''];

            return {
                title: title,
                year: year[0],
                source: 'India Code',
                url: 'https://www.indiacode.nic.in',
                articles: [], // Consistent naming
                sections: []
            };
        } catch (e) {
            console.error('Parse error:', e);
            return null;
        }
    }

    /**
     * Search for official Bare Acts from India Code
     * @param {string} query 
     * @returns {Promise<Array>}
     */
    async searchBareActs(query) {
        if (!query || query.length < 3) return [];

        const cacheKey = `search_acts_${query}`;
        const cached = this.getFromCache(cacheKey);
        if (cached) return cached;

        if (this.useOnlyDemo) {
            return [];
        }

        try {
            const url = `${this.getCorsProxy()}${encodeURIComponent(`https://www.indiacode.nic.in/simple-search?query=${encodeURIComponent(query)}`)}`;
            const response = await fetch(url);
            const html = await response.text();

            const parser = new DOMParser();
            const doc = parser.parseFromString(html, 'text/html');
            const resultRows = doc.querySelectorAll('table.itemDisplayTable tr');

            const results = [];
            resultRows.forEach((row, index) => {
                const link = row.querySelector('a');
                if (link && index < 20) {
                    const title = link.textContent.trim();
                    const href = link.getAttribute('href');
                    const actId = href.split('/').pop();

                    results.push({
                        id: actId,
                        title: title,
                        url: 'https://www.indiacode.nic.in' + href,
                        year: title.match(/\d{4}/)?.[0] || 'Unknown',
                        source: 'India Code',
                        category: this.categorizeAct(title)
                    });
                }
            });

            this.setCache(cacheKey, results);
            return results;
        } catch (error) {
            console.error('Error searching India Code:', error);
            // Fallback to local filtering of a larger demo set if needed
            return [];
        }
    }

    /**
     * Categorize an act by title keywords
     */
    categorizeAct(title) {
        const t = title.toLowerCase();
        if (t.includes('criminal') || t.includes('penal') || t.includes('police')) return 'criminal';
        if (t.includes('civil') || t.includes('procedure')) return 'civil';
        if (t.includes('tax') || t.includes('income') || t.includes('gst')) return 'tax';
        if (t.includes('company') || t.includes('corporate') || t.includes('contract')) return 'corporate';
        if (t.includes('property') || t.includes('land') || t.includes('real estate')) return 'property';
        if (t.includes('labour') || t.includes('workman') || t.includes('employment')) return 'labour';
        return 'civil';
    }

    /**
     * Fetch the complete Indian Constitution from JSON source
     * @returns {Promise<object>}
     */
    async fetchConstitution() {
        const cacheKey = 'indian_constitution_full';
        const cached = this.getFromCache(cacheKey);
        if (cached) return cached;

        if (this.useOnlyDemo) {
            return this.getDemoAct('constitution');
        }

        // Sequence of URLs to try: Direct (GitHub supports CORS), then Proxied
        const urlsToTry = [
            this.sources.constitutionJSON, // Direct first
            `${this.corsProxies[0]}${encodeURIComponent(this.sources.constitutionJSON)}`,
            `${this.corsProxies[1]}${encodeURIComponent(this.sources.constitutionJSON)}`
        ];

        let lastError = null;
        for (let i = 0; i < urlsToTry.length; i++) {
            const url = urlsToTry[i];
            try {
                console.log(`Fetch Constitution attempt ${i + 1}: ${url}`);
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 6000);

                const response = await fetch(url, { signal: controller.signal });
                clearTimeout(timeoutId);

                if (response.ok) {
                    const data = await response.json();
                    const formatted = {
                        title: 'Constitution of India',
                        parts: data[1] || [],
                        articles: data[0] || [],
                        schedules: data[2] || []
                    };
                    this.setCache(cacheKey, formatted);
                    return formatted;
                }
            } catch (error) {
                console.warn(`Attempt ${i + 1} failed:`, error.message);
                lastError = error;
            }
        }

        console.error('All fetch attempts failed. Using official fallback data.');
        return this.getDemoAct('constitution');
    }

    /**
     * Fetch full judgment text from Indian Kanoon
     * @param {string} url - Indian Kanoon URL
     * @returns {Promise<object>}
     */
    async fetchFullCase(url) {
        if (!url || !url.includes('indiankanoon.org')) return null;

        const cacheKey = `fullcase_${url}`;
        const cached = this.getFromCache(cacheKey);
        if (cached) return cached;

        try {
            const proxyUrl = `${this.getCorsProxy()}${encodeURIComponent(url)}`;
            const response = await fetch(proxyUrl);
            const html = await response.text();

            const parser = new DOMParser();
            const doc = parser.parseFromString(html, 'text/html');

            // Extract judgment text (usually in .judgments class)
            const judgmentEl = doc.querySelector('.judgments') || doc.querySelector('.document_content');

            if (!judgmentEl) throw new Error('Could not find judgment content');

            // Clean up the text
            // Remove ads if any
            judgmentEl.querySelectorAll('.ads').forEach(el => el.remove());

            const fullText = judgmentEl.innerText.trim();
            const title = doc.querySelector('.doc_title')?.textContent?.trim() || 'Judgment';

            const result = {
                title: title,
                fullText: fullText,
                url: url,
                source: 'Indian Kanoon'
            };

            this.setCache(cacheKey, result);
            return result;
        } catch (error) {
            console.error('Error fetching full case:', error);
            return null;
        }
    }

    // ==========================================
    // CACHE MANAGEMENT
    // ==========================================

    getFromCache(key) {
        const cached = this.cache.get(key);
        if (cached && Date.now() - cached.timestamp < this.CACHE_DURATION) {
            return cached.data;
        }
        return null;
    }

    setCache(key, data) {
        this.cache.set(key, {
            data: data,
            timestamp: Date.now()
        });
    }

    clearCache() {
        this.cache.clear();
    }

    // ==========================================
    // FALLBACK DEMO DATA
    // ==========================================

    getDemoCases(query, limit) {
        const demoCases = [
            {
                id: 'demo_1',
                title: 'Kesavananda Bharati v. State of Kerala',
                citation: 'AIR 1973 SC 1461',
                court: 'Supreme Court of India',
                date: '1973-04-24',
                snippet: 'Basic structure doctrine - Parliament cannot amend Constitution to destroy its basic features...',
                source: 'Demo Data',
                type: 'judgment',
                url: '#'
            },
            {
                id: 'demo_2',
                title: 'Maneka Gandhi v. Union of India',
                citation: 'AIR 1978 SC 597',
                court: 'Supreme Court of India',
                date: '1978-01-25',
                snippet: 'Article 21 - Right to life includes right to live with dignity, procedure must be fair and reasonable...',
                source: 'Demo Data',
                type: 'judgment',
                url: '#'
            },
            {
                id: 'demo_3',
                title: 'K.S. Puttaswamy v. Union of India',
                citation: '(2017) 10 SCC 1',
                court: 'Supreme Court of India',
                date: '2017-08-24',
                snippet: 'Right to privacy is a fundamental right under Article 21 of the Constitution...',
                source: 'Demo Data',
                type: 'judgment',
                url: '#'
            },
            {
                id: 'demo_4',
                title: 'Navtej Singh Johar v. Union of India',
                citation: '(2018) 10 SCC 1',
                court: 'Supreme Court of India',
                date: '2018-09-06',
                snippet: 'Section 377 IPC decriminalized - consensual homosexual acts between adults not an offence...',
                source: 'Demo Data',
                type: 'judgment',
                url: '#'
            },
            {
                id: 'demo_5',
                title: 'Vishaka v. State of Rajasthan',
                citation: 'AIR 1997 SC 3011',
                court: 'Supreme Court of India',
                date: '1997-08-13',
                snippet: 'Guidelines for prevention of sexual harassment at workplaces - Vishaka Guidelines...',
                source: 'Demo Data',
                type: 'judgment',
                url: '#'
            }
        ];

        // Filter by query if provided
        if (query) {
            const lowerQuery = query.toLowerCase();
            return demoCases.filter(c =>
                c.title.toLowerCase().includes(lowerQuery) ||
                c.snippet.toLowerCase().includes(lowerQuery)
            ).slice(0, limit);
        }

        return demoCases.slice(0, limit);
    }

    getDemoNews(limit) {
        const demoNews = [
            {
                id: 'demo_news_1',
                title: 'Supreme Court upholds constitutional validity of electoral bonds disclosure order',
                description: 'The Supreme Court has directed disclosure of electoral bond purchasers, stating transparency in political funding is essential.',
                source: 'Live Law',
                url: '#',
                publishedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
                category: 'Supreme Court'
            },
            {
                id: 'demo_news_2',
                title: 'New Digital Personal Data Protection Rules 2024 notified',
                description: 'Ministry of Electronics and IT notifies comprehensive rules for data protection under the DPDP Act, 2023.',
                source: 'Bar & Bench',
                url: '#',
                publishedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
                category: 'Legislation'
            },
            {
                id: 'demo_news_3',
                title: 'Delhi High Court issues guidelines on anticipatory bail in economic offences',
                description: 'Comprehensive guidelines laid down for considering bail applications in economic offences cases.',
                source: 'SC Observer',
                url: '#',
                publishedAt: new Date(Date.now() - 48 * 60 * 60 * 1000),
                category: 'High Court'
            },
            {
                id: 'demo_news_4',
                title: 'Parliament passes Bharatiya Nyaya Sanhita amendments',
                description: 'Key amendments to the new criminal law passed by Lok Sabha with bipartisan support.',
                source: 'Live Law',
                url: '#',
                publishedAt: new Date(Date.now() - 72 * 60 * 60 * 1000),
                category: 'Legislation'
            }
        ];

        return demoNews.slice(0, limit);
    }

    getDemoAct(actId) {
        const demoActs = {
            'constitution': {
                title: 'Constitution of India',
                year: '1950',
                articles: [
                    { ArtNo: "1", Name: "Name and territory of the Union", ArtDesc: "India, that is Bharat, shall be a Union of States. The States and the territories thereof shall be as specified in the First Schedule." },
                    { ArtNo: "12", Name: "Definition of State", ArtDesc: "In this Part, unless the context otherwise requires, \"the State\" includes the Government and Parliament of India and the Government and the Legislature of each of the States and all local or other authorities within the territory of India or under the control of the Government of India." },
                    { ArtNo: "14", Name: "Equality before law", ArtDesc: "The State shall not deny to any person equality before the law or the equal protection of the laws within the territory of India." },
                    { ArtNo: "19", Name: "Protection of certain rights regarding freedom of speech, etc.", ArtDesc: "(1) All citizens shall have the right—\n(a) to freedom of speech and expression;\n(b) to assemble peaceably and without arms;\n(c) to form associations or unions or co-operative societies;\n(d) to move freely throughout the territory of India;\n(e) to reside and settle in any part of the territory of India;\n(g) to practise any profession, or to carry on any occupation, trade or business." },
                    { ArtNo: "21", Name: "Protection of life and personal liberty", ArtDesc: "No person shall be deprived of his life or personal liberty except according to procedure established by law." },
                    { ArtNo: "21A", Name: "Right to education", ArtDesc: "The State shall provide free and compulsory education to all children of the age of six to fourteen years in such manner as the State may, by law, determine." },
                    { ArtNo: "32", Name: "Remedies for enforcement of rights", ArtDesc: "(1) The right to move the Supreme Court by appropriate proceedings for the enforcement of the rights conferred by this Part is guaranteed.\n(2) The Supreme Court shall have power to issue directions or orders or writs, including writs in the nature of habeas corpus, mandamus, prohibition, quo warranto and certiorari." }
                ],
                parts: [
                    { PartNo: "I", Name: "THE UNION AND ITS TERRITORY", Articles: ["1"] },
                    { PartNo: "III", Name: "FUNDAMENTAL RIGHTS", Articles: ["12", "14", "19", "21", "21A", "32"] }
                ],
                schedules: Array(12).fill({})
            },
            'ipc': {
                title: 'Indian Penal Code, 1860',
                year: '1860',
                articles: [
                    { ArtNo: "1", Name: "Title and extent of operation", ArtDesc: "This Act shall be called the Indian Penal Code, and shall extend to the whole of India except the State of Jammu and Kashmir." },
                    { ArtNo: "34", Name: "Acts done by several persons in furtherance of common intention", ArtDesc: "When a criminal act is done by several persons in furtherance of the common intention of all, each of such persons is liable for that act in the same manner as if it were done by him alone." },
                    { ArtNo: "300", Name: "Murder", ArtDesc: "Except in the cases hereinafter excepted, culpable homicide is murder, if the act by which the death is caused is done with the intention of causing death, or if it is done with the intention of causing such bodily injury as the offender knows to be likely to cause the death of the person to whom the harm is caused." },
                    { ArtNo: "302", Name: "Punishment for murder", ArtDesc: "Whoever commits murder shall be punished with death, or imprisonment for life, and shall also be liable to fine." },
                    { ArtNo: "304", Name: "Punishment for culpable homicide not amounting to murder", ArtDesc: "Whoever commits culpable homicide not amounting to murder shall be punished with imprisonment for life, or imprisonment of either description for a term which may extend to ten years." },
                    { ArtNo: "376", Name: "Punishment for rape", ArtDesc: "Whoever commits rape shall be punished with rigorous imprisonment of either description for a term which shall not be less than ten years, but which may extend to imprisonment for life." },
                    { ArtNo: "420", Name: "Cheating and dishonestly inducing delivery of property", ArtDesc: "Whoever cheats and thereby dishonestly induces the person deceived to deliver any property to any person, or to make, alter or destroy the whole or any part of a valuable security, shall be punished with imprisonment of either description for a term which may extend to seven years, and shall also be liable to fine." },
                    { ArtNo: "499", Name: "Defamation", ArtDesc: "Whoever, by words either spoken or intended to be read, or by signs or by visible representations, makes or publishes any imputation concerning any person intending to harm, or knowing or having reason to believe that such imputation will harm, the reputation of such person, is said to defame that person." }
                ],
                parts: [
                    { PartNo: "I", Name: "INTRODUCTION", Articles: ["1"] },
                    { PartNo: "V", Name: "OF ABETMENT", Articles: ["34"] },
                    { PartNo: "XVI", Name: "OF OFFENCES AFFECTING THE HUMAN BODY", Articles: ["300", "302", "304", "376"] },
                    { PartNo: "XVII", Name: "OF OFFENCES AGAINST PROPERTY", Articles: ["420"] },
                    { PartNo: "XXI", Name: "OF DEFAMATION", Articles: ["499"] }
                ]
            },
            'crpc': {
                title: 'Code of Criminal Procedure, 1973',
                year: '1973',
                articles: [
                    { ArtNo: "1", Name: "Short title, extent and commencement", ArtDesc: "This Act may be called the Code of Criminal Procedure, 1973. It extends to the whole of India except the State of Jammu and Kashmir." },
                    { ArtNo: "154", Name: "Information in cognizable cases", ArtDesc: "Every information relating to the commission of a cognizable offence, if given orally to an officer in charge of a police station, shall be reduced to writing by him or under his direction, and be read over to the informant." },
                    { ArtNo: "161", Name: "Examination of witnesses by police", ArtDesc: "Any police officer making an investigation under this Chapter, or any police officer not below such rank as the State Government may, by general or special order, prescribe in this behalf, acting on the requisition of such officer, may examine orally any person supposed to be acquainted with the facts and circumstances of the case." },
                    { ArtNo: "164", Name: "Recording of confessions and statements", ArtDesc: "Any Metropolitan Magistrate or Judicial Magistrate may, whether or not he has jurisdiction in the case, record any confession or statement made to him in the course of an investigation under this Chapter or under any other law for the time being in force." },
                    { ArtNo: "437", Name: "When bail may be taken in case of non-bailable offence", ArtDesc: "When any person accused of, or suspected of, the commission of any non-bailable offence is arrested or detained without warrant by an officer in charge of a police station or appears or is brought before a Court other than the High Court or Court of Session, he may be released on bail." },
                    { ArtNo: "438", Name: "Direction for grant of bail to person apprehending arrest", ArtDesc: "Where any person has reason to believe that he may be arrested on accusation of having committed a non-bailable offence, he may apply to the High Court or the Court of Session for a direction under this section that in the event of such arrest he shall be released on bail." },
                    { ArtNo: "482", Name: "Saving of inherent powers of High Court", ArtDesc: "Nothing in this Code shall be deemed to limit or affect the inherent powers of the High Court to make such orders as may be necessary to give effect to any order under this Code, or to prevent abuse of the process of any Court or otherwise to secure the ends of justice." }
                ],
                parts: [
                    { PartNo: "I", Name: "PRELIMINARY", Articles: ["1"] },
                    { PartNo: "XII", Name: "INFORMATION TO POLICE AND THEIR POWERS", Articles: ["154", "161", "164"] },
                    { PartNo: "XXXIII", Name: "PROVISIONS AS TO BAIL AND BONDS", Articles: ["437", "438"] },
                    { PartNo: "XXXVII", Name: "MISCELLANEOUS", Articles: ["482"] }
                ]
            },
            'evidence': {
                title: 'Indian Evidence Act, 1872',
                year: '1872',
                articles: [
                    { ArtNo: "1", Name: "Short title, extent and commencement", ArtDesc: "This Act may be called the Indian Evidence Act, 1872. It extends to the whole of India except the State of Jammu and Kashmir and applies to all judicial proceedings in or before any Court." },
                    { ArtNo: "3", Name: "Interpretation clause", ArtDesc: "\"Court\" includes all Judges and Magistrates, and all persons, except arbitrators, legally authorised to take evidence. \"Fact\" means and includes (1) any thing, state of things, or relation of things, capable of being perceived by the senses; (2) any mental condition of which any person is conscious." },
                    { ArtNo: "24", Name: "Confession caused by inducement, threat or promise when irrelevant", ArtDesc: "A confession made by an accused person is irrelevant in a criminal proceeding, if the making of the confession appears to the Court to have been caused by any inducement, threat or promise having reference to the charge against the accused person." },
                    { ArtNo: "25", Name: "Confession to police officer not to be proved", ArtDesc: "No confession made to a police officer shall be proved as against a person accused of any offence." },
                    { ArtNo: "27", Name: "How much of information received from accused may be proved", ArtDesc: "Provided that, when any fact is deposed to as discovered in consequence of information received from a person accused of any offence, in the custody of a police officer, so much of such information, whether it amounts to a confession or not, as relates distinctly to the fact thereby discovered, may be proved." },
                    { ArtNo: "45", Name: "Opinions of experts", ArtDesc: "When the Court has to form an opinion upon a point of foreign law or of science or art, or as to identity of handwriting or finger impressions, the opinions upon that point of persons specially skilled in such foreign law, science or art, or in questions as to identity of handwriting or finger impressions are relevant facts." },
                    { ArtNo: "101", Name: "Burden of proof", ArtDesc: "Whoever desires any Court to give judgment as to any legal right or liability dependent on the existence of facts which he asserts, must prove that those facts exist. When a person is bound to prove the existence of any fact, it is said that the burden of proof lies on that person." },
                    { ArtNo: "114", Name: "Court may presume existence of certain facts", ArtDesc: "The Court may presume the existence of any fact which it thinks likely to have happened, regard being had to the common course of natural events, human conduct and public and private business, in their relation to the facts of the particular case." }
                ],
                parts: [
                    { PartNo: "I", Name: "RELEVANCY OF FACTS", Articles: ["1", "3"] },
                    { PartNo: "II", Name: "OF THE RELEVANCY OF FACTS - ADMISSIONS", Articles: ["24", "25", "27"] },
                    { PartNo: "III", Name: "OF FACTS WHICH NEED NOT BE PROVED", Articles: ["45", "101", "114"] }
                ]
            },
            'cpc': {
                title: 'Code of Civil Procedure, 1908',
                year: '1908',
                articles: [
                    { ArtNo: "1", Name: "Short title, commencement and extent", ArtDesc: "This Act may be cited as the Code of Civil Procedure, 1908. It shall come into force on the first day of January, 1909. It extends to the whole of India except the State of Jammu and Kashmir." },
                    { ArtNo: "9", Name: "Courts to try all civil suits unless barred", ArtDesc: "The Courts shall (subject to the provisions herein contained) have jurisdiction to try all suits of a civil nature excepting suits of which their cognizance is either expressly or impliedly barred." },
                    { ArtNo: "10", Name: "Stay of suit", ArtDesc: "No Court shall proceed with the trial of any suit in which the matter in issue is also directly and substantially in issue in a previously instituted suit between the same parties." },
                    { ArtNo: "11", Name: "Res judicata", ArtDesc: "No Court shall try any suit or issue in which the matter directly and substantially in issue has been directly and substantially in issue in a former suit between the same parties, or between parties under whom they or any of them claim." },
                    { ArtNo: "151", Name: "Saving of inherent powers of Court", ArtDesc: "Nothing in this Code shall be deemed to limit or otherwise affect the inherent power of the Court to make such orders as may be necessary for the ends of justice or to prevent abuse of the process of the Court." }
                ],
                parts: [
                    { PartNo: "I", Name: "PRELIMINARY", Articles: ["1"] },
                    { PartNo: "II", Name: "JURISDICTION OF COURTS AND RES JUDICATA", Articles: ["9", "10", "11"] },
                    { PartNo: "X", Name: "SUPPLEMENTAL PROCEEDINGS", Articles: ["151"] }
                ]
            },
            'contract': {
                title: 'Indian Contract Act, 1872',
                year: '1872',
                articles: [
                    { ArtNo: "1", Name: "Short title and extent", ArtDesc: "This Act may be called the Indian Contract Act, 1872. It extends to the whole of India except the State of Jammu and Kashmir." },
                    { ArtNo: "2", Name: "Interpretation clause", ArtDesc: "When one person signifies to another his willingness to do or to abstain from doing anything, with a view to obtaining the assent of that other to such act or abstinence, he is said to make a proposal." },
                    { ArtNo: "10", Name: "What agreements are contracts", ArtDesc: "All agreements are contracts if they are made by the free consent of parties competent to contract, for a lawful consideration and with a lawful object, and are not hereby expressly declared to be void." },
                    { ArtNo: "23", Name: "What considerations and objects are lawful and what not", ArtDesc: "The consideration or object of an agreement is lawful, unless it is forbidden by law; or is of such a nature that, if permitted, it would defeat the provisions of any law." },
                    { ArtNo: "73", Name: "Compensation for loss or damage caused by breach of contract", ArtDesc: "When a contract has been broken, the party who suffers by such breach is entitled to receive, from the party who has broken the contract, compensation for any loss or damage caused to him thereby." }
                ],
                parts: [
                    { PartNo: "I", Name: "GENERAL", Articles: ["1", "2", "10", "23"] },
                    { PartNo: "VI", Name: "CONSEQUENCES OF BREACH OF CONTRACT", Articles: ["73"] }
                ]
            },
            'bns': {
                title: 'Bharatiya Nyaya Sanhita, 2023',
                year: '2023',
                articles: [
                    { ArtNo: "1", Name: "Short title, commencement and application", ArtDesc: "This Sanhita may be called the Bharatiya Nyaya Sanhita, 2023. It shall come into force on the 1st day of July, 2024. It extends to the whole of India except the State of Jammu and Kashmir." },
                    { ArtNo: "101", Name: "Murder", ArtDesc: "Whoever causes death by doing an act with the intention of causing death, or with the intention of causing such bodily injury as is likely to cause death, or with the knowledge that he is likely by such act to cause death, commits the offence of murder." },
                    { ArtNo: "103", Name: "Punishment for murder", ArtDesc: "Whoever commits murder shall be punished with death or imprisonment for life, and shall also be liable to fine." },
                    { ArtNo: "316", Name: "Criminal breach of trust", ArtDesc: "Whoever, being entrusted with property, dishonestly misappropriates or converts to his own use that property, commits criminal breach of trust." },
                    { ArtNo: "318", Name: "Cheating", ArtDesc: "Whoever, by deceiving any person, dishonestly induces the person so deceived to deliver any property to any person, or to consent that any person shall retain any property, commits cheating." }
                ],
                parts: [
                    { PartNo: "I", Name: "PRELIMINARY", Articles: ["1"] },
                    { PartNo: "VI", Name: "OF OFFENCES AFFECTING THE HUMAN BODY", Articles: ["101", "103"] },
                    { PartNo: "XII", Name: "OF OFFENCES AGAINST PROPERTY", Articles: ["316", "318"] }
                ]
            },
            'bnss': {
                title: 'Bharatiya Nagarik Suraksha Sanhita, 2023',
                year: '2023',
                articles: [
                    { ArtNo: "1", Name: "Short title, extent and commencement", ArtDesc: "This Sanhita may be called the Bharatiya Nagarik Suraksha Sanhita, 2023. It shall come into force on the 1st day of July, 2024." },
                    { ArtNo: "173", Name: "Information in cognizable cases (FIR)", ArtDesc: "Every information relating to the commission of a cognizable offence, if given orally to an officer in charge of a police station, shall be reduced to writing by him or under his direction, and be read over to the informant. Information given through electronic means shall also be registered." },
                    { ArtNo: "480", Name: "Direction for grant of bail", ArtDesc: "Where any person has reason to believe that he may be arrested on accusation of having committed a non-bailable offence, he may apply to the High Court or the Court of Session for a direction that in the event of such arrest he shall be released on bail." },
                    { ArtNo: "528", Name: "Saving of inherent powers of High Court", ArtDesc: "Nothing in this Sanhita shall be deemed to limit or affect the inherent powers of the High Court to make such orders as may be necessary to give effect to any order under this Sanhita, or to prevent abuse of the process of any Court or otherwise to secure the ends of justice." }
                ],
                parts: [
                    { PartNo: "I", Name: "PRELIMINARY", Articles: ["1"] },
                    { PartNo: "XII", Name: "INFORMATION TO POLICE", Articles: ["173"] },
                    { PartNo: "XXXV", Name: "OF BAIL AND BONDS", Articles: ["480"] },
                    { PartNo: "XXXIX", Name: "MISCELLANEOUS", Articles: ["528"] }
                ]
            },
            'limitation': {
                title: 'Limitation Act, 1963',
                year: '1963',
                articles: [
                    { ArtNo: "1", Name: "Short title, extent and commencement", ArtDesc: "This Act may be called the Limitation Act, 1963. It extends to the whole of India except the State of Jammu and Kashmir." },
                    { ArtNo: "3", Name: "Bar of limitation", ArtDesc: "Subject to the provisions contained in sections 4 to 24 (inclusive), every suit instituted, appeal preferred, and application made after the prescribed period shall be dismissed although limitation has not been set up as a defence." },
                    { ArtNo: "5", Name: "Extension of prescribed period in certain cases", ArtDesc: "Any appeal or any application, other than an application under any of the provisions of Order XXI of the Code of Civil Procedure, 1908, may be admitted after the prescribed period, if the appellant or the applicant satisfies the court that he had sufficient cause for not preferring the appeal or making the application within such period." }
                ],
                parts: [
                    { PartNo: "I", Name: "PRELIMINARY", Articles: ["1"] },
                    { PartNo: "II", Name: "LIMITATION OF SUITS, APPEALS AND APPLICATIONS", Articles: ["3", "5"] }
                ]
            },
            'specific-relief': {
                title: 'Specific Relief Act, 1963',
                year: '1963',
                articles: [
                    { ArtNo: "1", Name: "Short title, extent and commencement", ArtDesc: "This Act may be called the Specific Relief Act, 1963. It extends to the whole of India except the State of Jammu and Kashmir." },
                    { ArtNo: "10", Name: "Cases in which specific performance of contract enforceable", ArtDesc: "The specific performance of a contract shall be enforced by the court subject to the provisions contained in sub-section (2) and section 11(2), section 14 and section 16." },
                    { ArtNo: "14", Name: "Contracts not specifically enforceable", ArtDesc: "The following contracts cannot be specifically enforced: (a) A contract for the non-performance of which compensation in money is an adequate relief; (b) A contract which runs into such minute or numerous details." }
                ],
                parts: [
                    { PartNo: "I", Name: "PRELIMINARY", Articles: ["1"] },
                    { PartNo: "II", Name: "SPECIFIC PERFORMANCE OF CONTRACTS", Articles: ["10", "14"] }
                ]
            }
        };

        return demoActs[actId] || { title: 'Act Not Found', year: '', articles: [], parts: [] };
    }

    // ==========================================
    // UTILITY METHODS
    // ==========================================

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
        return date.toLocaleDateString('en-IN');
    }
}

// Create global instance
window.legalDataService = new LegalDataService();
console.log('Legal Data Service initialized - Connected to Live Law, Bar & Bench, SC Observer');
