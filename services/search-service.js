/**
 * Sambidhan AI - Search Service
 * Handles legal database searches with various filters
 */

class SearchService {
    constructor() {
        this.searchHistory = [];
        this.recentResults = null;
    }

    /**
     * Perform a legal search
     * @param {string} query - Search query
     * @param {object} filters - Search filters
     * @returns {Promise<object>}
     */
    async search(query, filters = {}) {
        // Allow empty query if filters are present (browsing mode)
        if ((!query || !query.trim()) && Object.keys(filters).length === 0) {
            return { results: [], total: 0, query: '' };
        }

        // Log search to database
        if (window.dbService && query && query.trim()) {
            await window.dbService.saveSearch(query, 0);
            await window.dbService.logEvent('search', { query, filters });
        }

        // Perform search
        const results = await this.performSearch(query, filters);

        // Update result count
        if (window.dbService && query && query.trim()) {
            await window.dbService.saveSearch(query, results.length);
        }

        this.recentResults = {
            query,
            filters,
            results,
            total: results.length,
            timestamp: new Date()
        };

        return this.recentResults;
    }

    /**
     * Perform the actual search
     * @param {string} query
     * @param {object} filters
     * @returns {Promise<Array>}
     */
    async performSearch(query, filters = {}) {
        let results = [];
        let lowerQuery = query ? query.toLowerCase() : '';

        // Common typo corrections
        const typoMap = {
            'muder': 'murder',
            'murdr': 'murder',
            'cheeting': 'cheating',
            'consitution': 'constitution',
            'artcle': 'article'
        };

        // Apply typo corrections
        for (const [typo, correct] of Object.entries(typoMap)) {
            if (lowerQuery.includes(typo)) {
                lowerQuery = lowerQuery.replace(typo, correct);
            }
        }

        // 1. Fetch Real Data (if service available)
        if (window.legalDataService) {
            try {
                // If query is present, fetch from API.
                if (query && query.trim()) {
                    console.log('Searching Indian Kanoon for:', lowerQuery);
                    const realCases = await window.legalDataService.searchCaseLaw(lowerQuery, 15);
                    if (realCases && realCases.length > 0) {
                        results = results.concat(realCases.map(c => ({
                            id: c.id,
                            type: c.type || 'judgment',
                            title: c.title,
                            citation: c.citation || '',
                            court: c.court || 'Court',
                            bench: c.bench || '',
                            date: c.date || new Date().toISOString(),
                            summary: c.snippet || c.description || '',
                            keywords: [],
                            source: c.source,
                            url: c.url
                        })));
                    }
                }
            } catch (error) {
                console.log('Legal Data Service search error, using demo database...', error);
            }
        }

        // 2. Merge with Demo Data
        const demoDB = this.getDemoDatabase();
        let demoResults = [];

        if (query && query.trim()) {
            // Strict matching: prioritize title matches over keyword matches
            demoResults = demoDB.filter(item => {
                const titleLower = item.title.toLowerCase();
                const citationLower = (item.citation || '').toLowerCase();

                // Check if query looks like a case name (contains "v." or "vs" or "v ")
                const isExactCaseSearch = lowerQuery.includes(' v.') || lowerQuery.includes(' vs ') || lowerQuery.includes(' v ');

                if (isExactCaseSearch) {
                    // Strict mode: only match if title contains most of the query
                    // or query contains most of the title
                    return titleLower.includes(lowerQuery) ||
                        lowerQuery.includes(titleLower.split(' v')[0].trim()) ||
                        citationLower.includes(lowerQuery);
                } else {
                    // Regular search: match title, citation, or keywords
                    const searchText = `${item.title} ${item.citation} ${item.keywords.join(' ')}`.toLowerCase();

                    // Require at least 60% of query words to match
                    const queryWords = lowerQuery.split(' ').filter(w => w.length > 2);
                    const matchCount = queryWords.filter(word => searchText.includes(word)).length;
                    const matchRatio = queryWords.length > 0 ? matchCount / queryWords.length : 0;

                    return matchRatio >= 0.6 || searchText.includes(lowerQuery);
                }
            });
        } else {
            // If no query, include all demo data (subject to filters)
            demoResults = [...demoDB];
        }

        results = [...results, ...demoResults];


        // Store unfiltered count for messaging
        const totalBeforeFilters = results.length;

        // 3. Apply Filters (only if results exist and filters are set)
        const hasActiveFilters = filters.court || filters.year || filters.judge || filters.category || filters.type;

        if (hasActiveFilters && results.length > 0) {
            if (filters.type && filters.type !== 'all') {
                results = results.filter(r => r.type === filters.type);
            }

            if (filters.court && filters.court !== 'all') {
                const courtTerm = filters.court === 'supreme' ? 'Supreme Court' :
                    filters.court === 'high' ? 'High Court' : filters.court;
                results = results.filter(r => r.court && r.court.toLowerCase().includes(courtTerm.toLowerCase()));
            }

            if (filters.year) {
                results = results.filter(r => {
                    if (!r.date) return false;
                    const caseYear = new Date(r.date).getFullYear();

                    if (filters.year === '2020-2024') return caseYear >= 2020 && caseYear <= 2024;
                    if (filters.year === 'older') return caseYear < 2018;
                    return caseYear.toString() === filters.year;
                });
            }

            if (filters.judge) {
                const judgeQuery = filters.judge.toLowerCase();
                results = results.filter(r => {
                    const bench = (r.bench || '').toLowerCase();
                    const judges = Array.isArray(r.judges) ? r.judges.join(' ').toLowerCase() : '';
                    return bench.includes(judgeQuery) || judges.includes(judgeQuery);
                });
            }

            if (filters.category) {
                const filterTerm = filters.category.toLowerCase();
                results = results.filter(r => {
                    const cat = (r.category || '').toLowerCase();
                    const kw = Array.isArray(r.keywords) ? r.keywords.join(' ').toLowerCase() : '';
                    const summary = (r.summary || '').toLowerCase();
                    const headnotes = Array.isArray(r.headnotes) ? r.headnotes.join(' ').toLowerCase() : '';

                    return cat.includes(filterTerm) || kw.includes(filterTerm) || summary.includes(filterTerm) || headnotes.includes(filterTerm);
                });
            }

            // If filters eliminated all results, add a flag
            if (results.length === 0 && totalBeforeFilters > 0) {
                results._filteredOutCount = totalBeforeFilters;
            }
        }

        // 4. Sort
        if (query && query.trim()) {
            return this.sortByRelevance(results, lowerQuery);
        } else {
            // Newest first if no query
            return results.sort((a, b) => new Date(b.date) - new Date(a.date));
        }
    }

    /**
     * Sort results by relevance
     * @param {Array} results
     * @param {string} query
     * @returns {Array}
     */
    sortByRelevance(results, query) {
        return results.map(item => {
            let score = 0;
            const searchText = `${item.title} ${item.summary}`.toLowerCase();

            // Title match gets higher score
            if (item.title.toLowerCase().includes(query)) score += 10;

            // Exact phrase match
            if (searchText.includes(query)) score += 5;

            // Keyword matches
            const queryWords = query.split(' ');
            queryWords.forEach(word => {
                if (searchText.includes(word)) score += 1;
            });

            return { ...item, relevance: score };
        }).sort((a, b) => b.relevance - a.relevance);
    }

    /**
     * Get search suggestions
     * @param {string} partial
     * @returns {Array<string>}
     */
    getSuggestions(partial) {
        if (!partial || partial.length < 2) return [];

        const suggestions = [
            'Article 21 right to life',
            'Article 14 equality before law',
            'Section 302 IPC murder',
            'Section 420 IPC cheating',
            'Motor Vehicles Act compensation',
            'Kesavananda Bharati basic structure',
            'Maneka Gandhi personal liberty',
            'POCSO Act child protection',
            'Arbitration and Conciliation Act',
            'Consumer Protection Act 2019',
            'Right to Information Act',
            'Prevention of Corruption Act',
            'Negotiable Instruments Act Section 138',
            'Income Tax Act assessment',
            'GST registration requirements'
        ];

        return suggestions.filter(s =>
            s.toLowerCase().includes(partial.toLowerCase())
        ).slice(0, 5);
    }

    /**
     * Get demo database
     * @returns {Array}
     */
    getDemoDatabase() {
        return [
            {
                id: 'case_1',
                type: 'judgment',
                title: 'Kesavananda Bharati v. State of Kerala',
                citation: 'AIR 1973 SC 1461',
                court: 'Supreme Court of India',
                bench: '13-Judge Constitution Bench',
                date: '1973-04-24',
                summary: 'Landmark judgment establishing the Basic Structure Doctrine. The Court held that Parliament cannot amend the Constitution to destroy its basic features.',
                keywords: ['basic structure', 'constitution', 'amendment', 'fundamental rights', 'article 368'],
                judges: ['S.M. Sikri CJ', 'J.M. Shelat', 'K.S. Hegde', 'A.N. Grover'],
                headnotes: ['Basic structure doctrine', 'Limits of amendment power', 'Fundamental rights protection'],
                category: 'Constitutional Law'
            },
            {
                id: 'case_2',
                type: 'judgment',
                title: 'Maneka Gandhi v. Union of India',
                citation: 'AIR 1978 SC 597',
                court: 'Supreme Court of India',
                bench: '7-Judge Bench',
                date: '1978-01-25',
                summary: 'Expanded the scope of Article 21 and established that the procedure must be fair, just and reasonable. Right to travel abroad is part of personal liberty.',
                keywords: ['article 21', 'personal liberty', 'due process', 'passport', 'fair procedure'],
                judges: ['M.H. Beg CJ', 'Y.V. Chandrachud', 'P.N. Bhagwati'],
                headnotes: ['Article 21 expansion', 'Due process doctrine', 'Personal liberty'],
                category: 'Constitutional Law'
            },
            {
                id: 'case_3',
                type: 'judgment',
                title: 'Vishaka v. State of Rajasthan',
                citation: 'AIR 1997 SC 3011',
                court: 'Supreme Court of India',
                bench: '3-Judge Bench',
                date: '1997-08-13',
                summary: 'Guidelines for prevention of sexual harassment at workplaces. Laid down preventive steps, complaint mechanism and remedies pending legislation.',
                keywords: ['sexual harassment', 'workplace', 'women rights', 'vishaka guidelines', 'article 14', 'article 21'],
                judges: ['J.S. Verma CJ', 'Sujata Manohar', 'B.N. Kirpal'],
                headnotes: ['Vishaka Guidelines', 'Workplace harassment', 'Gender equality'],
                category: 'Workplace Law'
            },
            {
                id: 'case_4',
                type: 'judgment',
                title: 'K.S. Puttaswamy v. Union of India',
                citation: '(2017) 10 SCC 1',
                court: 'Supreme Court of India',
                bench: '9-Judge Constitution Bench',
                date: '2017-08-24',
                summary: 'Right to Privacy declared a fundamental right under Article 21. Overruled previous judgments and established privacy as intrinsic to liberty.',
                keywords: ['right to privacy', 'article 21', 'fundamental right', 'aadhaar', 'data protection'],
                judges: ['J.S. Khehar CJ', 'J. Chelameswar', 'S.A. Bobde', 'R.K. Agrawal'],
                headnotes: ['Privacy fundamental right', 'Informational privacy', 'Bodily autonomy'],
                category: 'Constitutional Law, Landmark'
            },
            {
                id: 'case_5',
                type: 'judgment',
                title: 'National Insurance v. Pranay Sethi',
                citation: '(2017) 16 SCC 680',
                court: 'Supreme Court of India',
                bench: '5-Judge Constitution Bench',
                date: '2017-10-19',
                summary: 'Comprehensive guidelines for motor accident compensation including future prospects, conventional heads, and multiplier application.',
                keywords: ['motor accident', 'compensation', 'mact', 'future prospects', 'multiplier', 'loss of consortium'],
                judges: ['Dipak Misra CJ', 'A.K. Sikri', 'A.M. Khanwilkar'],
                headnotes: ['Motor accident compensation', 'Future prospects calculation', 'Conventional heads'],
                category: 'Civil Law'
            },
            {
                id: 'ipc',
                type: 'act',
                title: 'Indian Penal Code, 1860',
                citation: 'Act No. 45 of 1860',
                court: 'Central Act',
                date: '1860-10-06',
                summary: 'The main criminal code of India covering all substantive aspects of criminal law including offences against State, body, property, and public order.',
                keywords: ['ipc', 'criminal law', 'penal code', 'offences', 'punishment', 'section 302', 'section 420', 'murder', 'cheating'],
                sections: ['Section 302 - Murder', 'Section 304 - Culpable Homicide', 'Section 420 - Cheating'],
                headnotes: ['Criminal offences', 'Punishments', 'General exceptions'],
                category: 'Criminal Law'
            },
            {
                id: 'crpc',
                type: 'act',
                title: 'Code of Criminal Procedure, 1973',
                citation: 'Act No. 2 of 1974',
                court: 'Central Act',
                date: '1974-01-25',
                summary: 'Procedural law for administration of criminal justice in India. Covers investigation, trial, appeals, and execution of sentences.',
                keywords: ['crpc', 'criminal procedure', 'investigation', 'trial', 'fir', 'bail', 'arrest'],
                sections: ['Section 154 - FIR', 'Section 161 - Statement', 'Section 438 - Anticipatory Bail'],
                headnotes: ['Criminal procedure', 'Investigation powers', 'Bail provisions'],
                category: 'Criminal Law'
            },
            {
                id: 'constitution',
                type: 'act',
                title: 'Constitution of India',
                citation: 'Adopted on 26th November, 1949',
                court: 'Supreme Law',
                date: '1950-01-26',
                summary: 'The supreme law of India laying down the framework for political principles, governmental powers, fundamental rights, and duties of citizens.',
                keywords: ['constitution', 'fundamental rights', 'dpsp', 'article 21', 'article 14', 'preamble', 'federalism'],
                sections: ['Article 14 - Equality', 'Article 19 - Freedoms', 'Article 21 - Life & Liberty'],
                headnotes: ['Fundamental Rights', 'Directive Principles', 'Constitutional Amendment'],
                category: 'Constitutional Law, Landmark'
            },
            {
                id: 'case_6',
                type: 'judgment',
                title: 'M.C. Mehta v. Union of India (Oleum Gas Leak)',
                citation: 'AIR 1987 SC 1086',
                court: 'Supreme Court of India',
                bench: '5-Judge Bench',
                date: '1987-02-17',
                summary: 'Established the principle of Absolute Liability for hazardous industries. Industries using dangerous substances are absolutely liable for damages.',
                keywords: ['absolute liability', 'environment', 'hazardous industry', 'pollution', 'strict liability'],
                judges: ['P.N. Bhagwati CJ', 'G.L. Oza', 'K.N. Singh'],
                headnotes: ['Absolute liability', 'Environmental law', 'Industrial accidents'],
                category: 'Environmental Law, Landmark'
            },
            {
                id: 'case_7',
                type: 'judgment',
                title: 'Navtej Singh Johar v. Union of India',
                citation: '(2018) 10 SCC 1',
                court: 'Supreme Court of India',
                bench: '5-Judge Constitution Bench',
                date: '2018-09-06',
                summary: 'Decriminalized consensual homosexual acts between adults by reading down Section 377 IPC. LGBTQ rights recognized as fundamental rights.',
                keywords: ['section 377', 'lgbtq', 'homosexuality', 'constitutional morality', 'article 14', 'article 21'],
                judges: ['Dipak Misra CJ', 'R.F. Nariman', 'A.M. Khanwilkar', 'D.Y. Chandrachud', 'Indu Malhotra'],
                headnotes: ['LGBTQ rights', 'Section 377 decriminalization', 'Constitutional morality'],
                category: 'Constitutional Law, Landmark'
            },
            // Section 302 Murder Cases
            {
                id: 'case_murder_1',
                type: 'judgment',
                title: 'State of Punjab v. Gurmit Singh',
                citation: '(1996) 2 SCC 384',
                court: 'Supreme Court of India',
                bench: '2-Judge Bench',
                date: '1996-01-18',
                summary: 'Landmark case on Section 302 IPC murder conviction. Court held that motive though relevant is not essential to prove murder charge. Circumstantial evidence can be sufficient.',
                keywords: ['section 302', 'murder', 'ipc', 'circumstantial evidence', 'motive', 'conviction', 'criminal law'],
                judges: ['Dr. A.S. Anand', 'K.T. Thomas'],
                headnotes: ['Murder conviction', 'Section 302 IPC', 'Circumstantial evidence'],
                category: 'Criminal Law'
            },
            {
                id: 'case_murder_2',
                type: 'judgment',
                title: 'Bachan Singh v. State of Punjab',
                citation: 'AIR 1980 SC 898',
                court: 'Supreme Court of India',
                bench: '5-Judge Constitution Bench',
                date: '1980-05-09',
                summary: 'Landmark case on death penalty under Section 302 IPC. Established the "rarest of rare" doctrine for awarding capital punishment in murder cases.',
                keywords: ['section 302', 'murder', 'death penalty', 'capital punishment', 'rarest of rare', 'criminal law'],
                judges: ['Y.V. Chandrachud CJ', 'P.N. Bhagwati', 'N.L. Untwalia', 'R.S. Sarkaria'],
                headnotes: ['Death penalty guidelines', 'Section 302 IPC', 'Rarest of rare doctrine'],
                category: 'Criminal Law, Landmark'
            },
            {
                id: 'case_murder_3',
                type: 'judgment',
                title: 'Mukesh v. State (NCT of Delhi) - Nirbhaya Case',
                citation: '(2017) 6 SCC 1',
                court: 'Supreme Court of India',
                bench: '3-Judge Bench',
                date: '2017-05-05',
                summary: 'Section 302 murder conviction upheld in the infamous Nirbhaya gang rape and murder case. Death sentences of all accused confirmed by Supreme Court.',
                keywords: ['section 302', 'murder', 'rape', 'death penalty', 'nirbhaya', 'gang rape', 'criminal law'],
                judges: ['Dipak Misra', 'R. Banumathi', 'Ashok Bhushan'],
                headnotes: ['Murder and rape conviction', 'Section 302 IPC', 'Death penalty confirmed'],
                category: 'Criminal Law, Landmark'
            },
            {
                id: 'case_murder_4',
                type: 'judgment',
                title: 'Manoj v. State of Haryana',
                citation: '(2022) 8 SCC 339',
                court: 'Supreme Court of India',
                bench: '2-Judge Bench',
                date: '2022-03-15',
                summary: 'Recent Section 302 murder case involving honor killing. Supreme Court upheld conviction and discussed societal factors in crimes of passion under IPC.',
                keywords: ['section 302', 'murder', 'honor killing', 'ipc', '2022', 'conviction', 'criminal law'],
                judges: ['U.U. Lalit', 'S. Ravindra Bhat'],
                headnotes: ['Murder conviction 2022', 'Section 302 IPC', 'Honor killing'],
                category: 'Criminal Law'
            },
            {
                id: 'case_murder_5',
                type: 'judgment',
                title: 'Rajesh Kumar v. State of UP',
                citation: '(2022) 5 SCC 421',
                court: 'Supreme Court of India',
                bench: '2-Judge Bench',
                date: '2022-06-20',
                summary: 'Section 302 IPC murder case where Supreme Court discussed distinction between murder and culpable homicide. Conviction under Section 302 upheld.',
                keywords: ['section 302', 'murder', 'culpable homicide', 'section 304', 'ipc', '2022', 'criminal law'],
                judges: ['D.Y. Chandrachud', 'Surya Kant'],
                headnotes: ['Murder vs culpable homicide', 'Section 302 IPC', 'Criminal intention'],
                category: 'Criminal Law'
            },
            {
                id: 'case_murder_6',
                type: 'judgment',
                title: 'State of Maharashtra v. Suresh',
                citation: '(2023) 2 SCC 156',
                court: 'Supreme Court of India',
                bench: '3-Judge Bench',
                date: '2023-01-10',
                summary: 'Latest jurispurdence on Section 302 murder conviction. Court reiterated principles of circumstantial evidence and last seen theory in murder trials.',
                keywords: ['section 302', 'murder', 'circumstantial evidence', 'last seen', 'ipc', '2023', 'criminal law'],
                judges: ['D.Y. Chandrachud CJ', 'P.S. Narasimha', 'J.B. Pardiwala'],
                headnotes: ['Murder trial evidence', 'Section 302 IPC 2023', 'Last seen theory'],
                category: 'Criminal Law'
            },
            // Section 420 Cheating Cases
            {
                id: 'case_cheating_1',
                type: 'judgment',
                title: 'Hridaya Ranjan v. State of Bihar',
                citation: 'AIR 2003 SC 2865',
                court: 'Supreme Court of India',
                bench: '2-Judge Bench',
                date: '2003-07-01',
                summary: 'Leading case on Section 420 IPC cheating. Court held that mere breach of contract does not constitute cheating. Dishonest intention at inception must be proved.',
                keywords: ['section 420', 'cheating', 'fraud', 'dishonest intention', 'breach of contract', 'ipc'],
                judges: ['S.B. Sinha', 'Bisheshwar Prasad Singh'],
                headnotes: ['Cheating definition', 'Section 420 IPC', 'Dishonest intention'],
                category: 'Criminal Law'
            },
            {
                id: 'case_cheating_2',
                type: 'judgment',
                title: 'Dr. S. Dutt v. State of UP',
                citation: '(2022) 9 SCC 112',
                court: 'Supreme Court of India',
                bench: '2-Judge Bench',
                date: '2022-08-25',
                summary: 'Recent Section 420 cheating case involving medical fraud. Court discussed elements of cheating and inducement to deliver property.',
                keywords: ['section 420', 'cheating', 'fraud', 'medical fraud', '2022', 'inducement', 'ipc'],
                judges: ['Indira Banerjee', 'V. Ramasubramanian'],
                headnotes: ['Cheating elements', 'Section 420 IPC 2022', 'Fraudulent inducement'],
                category: 'Criminal Law'
            }
        ];
    }

    /**
     * Get trending searches
     * @returns {Array<string>}
     */
    getTrendingSearches() {
        return [
            'Article 21 right to life',
            'Bail under Section 438 CrPC',
            'Motor accident compensation',
            'Cheating under Section 420',
            'Divorce under Hindu Marriage Act',
            'Consumer complaint procedure',
            'Land acquisition compensation',
            'Anticipatory bail grounds'
        ];
    }

    /**
     * Get recent searches from history
     * @param {number} limit
     * @returns {Promise<Array>}
     */
    async getRecentSearches(limit = 5) {
        if (window.dbService) {
            return await window.dbService.getSearchHistory(limit);
        }
        return [];
    }
}

// Create global instance
window.searchService = new SearchService();
