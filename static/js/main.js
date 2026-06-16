// ----------------------------------------------------
// BigQuery Release Pulse - Client Logic
// ----------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
    // State management
    let releaseNotes = [];
    let selectedIds = new Set();
    let currentFilter = 'all';
    let searchQuery = '';
    let sortOrder = 'desc'; // 'desc' = Newest first, 'asc' = Oldest first
    
    // DOM Elements
    const feedGrid = document.getElementById('feed-grid');
    const emptyState = document.getElementById('empty-state');
    const searchInput = document.getElementById('search-input');
    const searchClear = document.getElementById('search-clear');
    const btnRefresh = document.getElementById('btn-refresh');
    const refreshIcon = document.getElementById('refresh-icon');
    const syncText = document.getElementById('sync-text');
    const sortSelect = document.getElementById('sort-select');
    const filterButtons = document.querySelectorAll('.filter-btn');
    const statCards = document.querySelectorAll('.stat-card');
    
    // Stats elements
    const statTotal = document.getElementById('stat-total');
    const statFeatures = document.getElementById('stat-features');
    const statFixes = document.getElementById('stat-fixes');
    const statIssues = document.getElementById('stat-issues');
    
    // Selection bar elements
    const selectionBar = document.getElementById('selection-bar');
    const selectionCount = document.getElementById('selection-count');
    const btnTweetSelected = document.getElementById('btn-tweet-selected');
    const btnClearSelection = document.getElementById('btn-clear-selection');
    
    // Modal elements
    const composerModal = document.getElementById('composer-modal');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const charCounter = document.getElementById('char-counter');
    const progressCircle = document.getElementById('progress-ring-circle');
    const btnCopyTweet = document.getElementById('btn-copy-tweet');
    const btnSendTweet = document.getElementById('btn-send-tweet');
    const tagChips = document.querySelectorAll('.tag-chip');
    const tweetPreviewCard = document.getElementById('tweet-preview-card');
    const previewDescText = document.getElementById('preview-desc-text');
    
    // Toast notification
    const toast = document.getElementById('toast');
    const toastMessage = document.getElementById('toast-message');
    
    // Constants for character counter circle
    const CIRCLE_RADIUS = 10;
    const CIRCLE_CIRCUMFERENCE = 2 * Math.PI * CIRCLE_RADIUS; // 62.83

    // Initialize SVG Progress Circle
    if (progressCircle) {
        progressCircle.style.strokeDasharray = `${CIRCLE_CIRCUMFERENCE} ${CIRCLE_CIRCUMFERENCE}`;
        progressCircle.style.strokeDashoffset = CIRCLE_CIRCUMFERENCE;
    }

    // --- API Calls ---

    async function fetchReleaseNotes(forceRefresh = false) {
        showLoadingState();
        btnRefresh.disabled = true;
        refreshIcon.classList.add('spin');
        syncText.textContent = "Syncing feed...";
        
        try {
            const url = `/api/release-notes${forceRefresh ? '?refresh=true' : ''}`;
            const response = await fetch(url);
            const result = await response.json();
            
            if (result.success) {
                releaseNotes = result.data;
                
                // Update Sync Status
                const dateObj = new Date(result.timestamp * 1000);
                const timeString = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                syncText.textContent = `Synced at ${timeString}`;
                
                // Clear any selections that no longer exist
                selectedIds.clear();
                updateSelectionBar();
                
                // Process and Render Data
                updateStats();
                applyFiltersAndRender();
                
                if (forceRefresh) {
                    showToast("Feed successfully refreshed!");
                }
            } else {
                throw new Error(result.error || "Failed to fetch data");
            }
        } catch (error) {
            console.error("Error fetching release notes:", error);
            showToast("Error fetching release notes from Google.", "error");
            syncText.textContent = "Sync failed";
            // If we have previous data, keep it, otherwise show empty
            if (releaseNotes.length === 0) {
                renderEmptyState();
            }
        } finally {
            btnRefresh.disabled = false;
            refreshIcon.classList.remove('spin');
        }
    }

    // --- Rendering Logic ---

    function showLoadingState() {
        feedGrid.innerHTML = '';
        emptyState.style.display = 'none';
        for (let i = 0; i < 6; i++) {
            const skeleton = document.createElement('div');
            skeleton.className = 'card skeleton-card';
            feedGrid.appendChild(skeleton);
        }
    }

    function renderEmptyState() {
        feedGrid.innerHTML = '';
        emptyState.style.display = 'block';
    }

    function updateStats() {
        const total = releaseNotes.length;
        const features = releaseNotes.filter(n => n.type.toLowerCase() === 'feature').length;
        // Fixes and Changes combined
        const fixes = releaseNotes.filter(n => ['fix', 'change'].includes(n.type.toLowerCase())).length;
        // Issues and Deprecations combined
        const issues = releaseNotes.filter(n => ['issue', 'deprecation'].includes(n.type.toLowerCase())).length;
        
        statTotal.textContent = total;
        statFeatures.textContent = features;
        statFixes.textContent = fixes;
        statIssues.textContent = issues;
    }

    function applyFiltersAndRender() {
        let filtered = [...releaseNotes];
        
        // Apply category filter
        if (currentFilter !== 'all') {
            if (currentFilter === 'Fix') {
                filtered = filtered.filter(n => ['fix', 'change'].includes(n.type.toLowerCase()));
            } else if (currentFilter === 'Issue') {
                filtered = filtered.filter(n => ['issue', 'deprecation'].includes(n.type.toLowerCase()));
            } else {
                filtered = filtered.filter(n => n.type.toLowerCase() === currentFilter.toLowerCase());
            }
        }
        
        // Apply search query
        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(n => 
                n.body_text.toLowerCase().includes(query) || 
                n.date.toLowerCase().includes(query) ||
                n.type.toLowerCase().includes(query)
            );
        }
        
        // Apply sorting
        filtered.sort((a, b) => {
            const dateA = new Date(a.updated || a.date);
            const dateB = new Date(b.updated || b.date);
            return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
        });
        
        // Render
        renderCards(filtered);
    }

    function renderCards(notes) {
        feedGrid.innerHTML = '';
        emptyState.style.display = 'none';
        
        if (notes.length === 0) {
            renderEmptyState();
            return;
        }
        
        notes.forEach(note => {
            const isSelected = selectedIds.has(note.id);
            const card = document.createElement('div');
            card.className = `card ${isSelected ? 'selected' : ''}`;
            card.dataset.id = note.id;
            
            // Map types to lowercase for class styling
            const typeClass = note.type.toLowerCase();
            
            card.innerHTML = `
                <div class="card-header">
                    <div class="card-meta">
                        <span class="card-date">${note.date}</span>
                        <div class="card-tag-wrapper">
                            <span class="badge ${typeClass}">${note.type}</span>
                        </div>
                    </div>
                    
                    <label class="select-checkbox-container">
                        <input type="checkbox" class="card-checkbox" ${isSelected ? 'checked' : ''}>
                        <span class="checkmark"></span>
                    </label>
                </div>
                
                <div class="card-body">
                    ${note.body_html}
                </div>
                
                <div class="card-actions">
                    <a href="${note.link}" target="_blank" rel="noopener noreferrer" class="card-link">
                        View GCP source <i class="fa-solid fa-arrow-up-right-from-square"></i>
                    </a>
                    <div class="card-action-buttons">
                        <button class="action-icon-btn copy-text-btn" title="Copy Text Only">
                            <i class="fa-regular fa-copy"></i>
                        </button>
                        <button class="action-icon-btn tweet-btn-card" title="Tweet this update">
                            <i class="fa-brands fa-x-twitter"></i>
                        </button>
                    </div>
                </div>
            `;
            
            // --- Wire up Card Events ---
            
            // Checkbox changes
            const checkbox = card.querySelector('.card-checkbox');
            checkbox.addEventListener('change', (e) => {
                e.stopPropagation();
                toggleSelect(note.id, checkbox.checked);
            });
            
            // Clicking card body/background (excluding links or buttons) also toggles checkbox
            card.addEventListener('click', (e) => {
                if (e.target.tagName !== 'A' && !e.target.closest('a') && !e.target.closest('.card-action-buttons') && !e.target.closest('.select-checkbox-container')) {
                    const nextVal = !selectedIds.has(note.id);
                    checkbox.checked = nextVal;
                    toggleSelect(note.id, nextVal);
                }
            });
            
            // Card Action: Copy text
            card.querySelector('.copy-text-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                copyToClipboard(note.body_text, "Release note text copied to clipboard!");
            });
            
            // Card Action: Tweet single update
            card.querySelector('.tweet-btn-card').addEventListener('click', (e) => {
                e.stopPropagation();
                openComposerForSingle(note);
            });
            
            feedGrid.appendChild(card);
        });
    }

    // --- Selection Operations ---

    function toggleSelect(id, checked) {
        if (checked) {
            selectedIds.add(id);
        } else {
            selectedIds.delete(id);
        }
        
        // Visually update the card if it's already rendered
        const card = document.querySelector(`.card[data-id="${id}"]`);
        if (card) {
            if (checked) {
                card.classList.add('selected');
            } else {
                card.classList.remove('selected');
            }
        }
        
        updateSelectionBar();
    }

    function updateSelectionBar() {
        const count = selectedIds.size;
        if (count > 0) {
            selectionBar.style.display = 'flex';
            selectionCount.textContent = `${count} item${count > 1 ? 's' : ''} selected`;
        } else {
            selectionBar.style.display = 'none';
        }
    }

    function clearAllSelections() {
        selectedIds.clear();
        updateSelectionBar();
        // Uncheck all rendered checkboxes
        document.querySelectorAll('.card-checkbox').forEach(cb => cb.checked = false);
        document.querySelectorAll('.card').forEach(card => card.classList.remove('selected'));
        showToast("Selection cleared.");
    }

    // --- Tweet Composer Dialog Helpers ---

    function updateProgressRing(length) {
        if (!progressCircle) return;
        const maxLength = 280;
        const percentage = Math.min((length / maxLength) * 100, 100);
        const offset = CIRCLE_CIRCUMFERENCE - (percentage / 100) * CIRCLE_CIRCUMFERENCE;
        progressCircle.style.strokeDashoffset = offset;
        
        // Color shifts based on characters remaining
        if (length > maxLength) {
            progressCircle.style.stroke = "#ef4444"; // Red
        } else if (length > maxLength - 20) {
            progressCircle.style.stroke = "#f59e0b"; // Yellow
        } else {
            progressCircle.style.stroke = "#1d9bf0"; // Twitter Blue
        }
    }

    function handleTweetTextChange() {
        const text = tweetTextarea.value;
        const length = text.length;
        charCounter.textContent = `${length} / 280`;
        
        if (length > 280) {
            charCounter.className = 'character-counter danger';
            btnSendTweet.disabled = false; // X allows intent, but we warn the user
        } else if (length > 260) {
            charCounter.className = 'character-counter warning';
            btnSendTweet.disabled = false;
        } else {
            charCounter.className = 'character-counter';
            btnSendTweet.disabled = false;
        }
        
        updateProgressRing(length);
    }

    function openComposer(initialText, sourceNote = null) {
        tweetTextarea.value = initialText;
        handleTweetTextChange();
        
        // Config preview card if single note source
        if (sourceNote) {
            tweetPreviewCard.style.display = 'block';
            previewDescText.textContent = sourceNote.body_text;
        } else {
            tweetPreviewCard.style.display = 'none';
        }
        
        composerModal.style.display = 'flex';
        tweetTextarea.focus();
    }

    function openComposerForSingle(note) {
        // Build clean tweet draft
        const emojiMap = {
            'Feature': '🚀',
            'Fix': '🔧',
            'Change': '⚙️',
            'Issue': '⚠️',
            'Deprecation': '🛑',
            'Update': '📢'
        };
        const emoji = emojiMap[note.type] || '📢';
        const headline = `${emoji} BigQuery ${note.type} (${note.date}): `;
        const hashtags = `\n\n#BigQuery #GoogleCloud`;
        const linkStr = `\n${note.link}`;
        
        // 280 limit formatting
        const reservedLen = headline.length + hashtags.length + linkStr.length;
        const maxContentLen = 280 - reservedLen;
        let content = note.body_text;
        
        if (content.length > maxContentLen) {
            content = content.substring(0, maxContentLen - 3) + "...";
        }
        
        const fullTweet = `${headline}${content}${hashtags}${linkStr}`;
        openComposer(fullTweet, note);
    }

    function openComposerForSelected() {
        if (selectedIds.size === 0) return;
        
        // Retrieve selected notes from our list
        const selectedNotes = releaseNotes.filter(n => selectedIds.has(n.id));
        
        // Sort notes by type or date
        const newestDate = selectedNotes[0].date;
        let headline = `📦 BigQuery Release Summary (${newestDate}):\n`;
        const hashtags = `\n#BigQuery #GoogleCloud #GCP`;
        
        // Compile summary list items
        let itemsStr = "";
        selectedNotes.forEach(note => {
            const emojiMap = {
                'Feature': '🚀',
                'Fix': '🔧',
                'Change': '⚙️',
                'Issue': '⚠️',
                'Deprecation': '🛑'
            };
            const emoji = emojiMap[note.type] || '•';
            // Truncate individual items if needed
            let itemDesc = note.body_text;
            if (itemDesc.length > 55) {
                itemDesc = itemDesc.substring(0, 52) + "...";
            }
            itemsStr += `\n${emoji} ${itemDesc}`;
        });
        
        // Google cloud feed link
        const sourceLink = `\n\nSource Details: ${selectedNotes[0].link}`;
        
        const reservedLen = headline.length + hashtags.length + sourceLink.length;
        const maxItemsLen = 280 - reservedLen;
        
        if (itemsStr.length > maxItemsLen) {
            // If items string is too long, we keep as many as possible and summarize
            itemsStr = itemsStr.substring(0, maxItemsLen - 4) + "\n...";
        }
        
        const fullTweet = `${headline}${itemsStr}${sourceLink}${hashtags}`;
        openComposer(fullTweet);
    }

    // --- User Interface Helpers ---

    function copyToClipboard(text, message) {
        navigator.clipboard.writeText(text).then(() => {
            showToast(message || "Copied to clipboard!");
        }).catch(err => {
            console.error('Failed to copy: ', err);
            showToast("Failed to copy. Please copy manually.", "error");
        });
    }

    function showToast(message, type = 'success') {
        toastMessage.textContent = message;
        
        const icon = toast.querySelector('.toast-icon');
        if (type === 'error') {
            icon.className = 'fa-solid fa-circle-xmark toast-icon';
            icon.style.color = '#ef4444';
            toast.style.borderColor = 'rgba(239, 68, 68, 0.4)';
        } else {
            icon.className = 'fa-solid fa-circle-check toast-icon';
            icon.style.color = '#10b981';
            toast.style.borderColor = 'var(--border-color-hover)';
        }
        
        toast.style.display = 'flex';
        
        // Hide after 3 seconds
        setTimeout(() => {
            toast.style.display = 'none';
        }, 3000);
    }

    // --- Event Handlers & Subscriptions ---

    // Sync button
    btnRefresh.addEventListener('click', () => {
        fetchReleaseNotes(true);
    });

    // Reset filters
    document.getElementById('btn-reset-filters').addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        searchClear.style.display = 'none';
        
        currentFilter = 'all';
        filterButtons.forEach(btn => {
            if (btn.dataset.type === 'all') btn.classList.add('active');
            else btn.classList.remove('active');
        });
        
        applyFiltersAndRender();
    });

    // Search input
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        if (searchQuery) {
            searchClear.style.display = 'block';
        } else {
            searchClear.style.display = 'none';
        }
        applyFiltersAndRender();
    });

    searchClear.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        searchClear.style.display = 'none';
        applyFiltersAndRender();
    });

    // Sorting selection
    sortSelect.addEventListener('change', (e) => {
        sortOrder = e.target.value;
        applyFiltersAndRender();
    });

    // Category filter pills
    filterButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            filterButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentFilter = btn.dataset.type;
            applyFiltersAndRender();
        });
    });

    // Sidebar Stats filters (clicking stat card updates active filters)
    statCards.forEach(card => {
        card.addEventListener('click', () => {
            const filterType = card.dataset.filter;
            
            // Update filter buttons visual
            filterButtons.forEach(b => {
                if (b.dataset.type.toLowerCase() === filterType.toLowerCase()) {
                    b.classList.add('active');
                } else {
                    b.classList.remove('active');
                }
            });
            
            currentFilter = filterType;
            applyFiltersAndRender();
        });
    });

    // Selection Bar Actions
    btnClearSelection.addEventListener('click', clearAllSelections);
    btnTweetSelected.addEventListener('click', openComposerForSelected);

    // Modal Events
    btnCloseModal.addEventListener('click', () => {
        composerModal.style.display = 'none';
    });
    
    // Close modal on click outside content window
    composerModal.addEventListener('click', (e) => {
        if (e.target === composerModal) {
            composerModal.style.display = 'none';
        }
    });

    tweetTextarea.addEventListener('input', handleTweetTextChange);

    // Hashtag Chips click inside composer
    tagChips.forEach(chip => {
        chip.addEventListener('click', () => {
            const tag = chip.dataset.tag;
            const currentVal = tweetTextarea.value;
            
            // Check if tag is already in tweet
            if (!currentVal.includes(tag)) {
                // Add space if needed
                const spacer = (currentVal.length > 0 && !currentVal.endsWith(' ')) ? ' ' : '';
                tweetTextarea.value = currentVal + spacer + tag;
                handleTweetTextChange();
                showToast(`Appended ${tag}!`);
            } else {
                showToast(`${tag} is already in the tweet.`);
            }
            tweetTextarea.focus();
        });
    });

    // Copy Tweet button
    btnCopyTweet.addEventListener('click', () => {
        copyToClipboard(tweetTextarea.value, "Tweet text copied! Ready to post.");
    });

    // Post to X button
    btnSendTweet.addEventListener('click', () => {
        const text = tweetTextarea.value;
        const xUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(xUrl, '_blank', 'width=550,height=420,menubar=no,toolbar=no,scrollbars=yes');
        composerModal.style.display = 'none';
        showToast("Opened Twitter Web Intent!");
    });

    // Initial Load
    fetchReleaseNotes(false);
});
