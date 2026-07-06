document.addEventListener('DOMContentLoaded', () => {
  // State Management
  const state = {
    selectedMenu: null,
    userVoted: false,
    voterName: '',
    scriptUrl: localStorage.getItem('lunch_vote_script_url') || 'https://script.google.com/macros/s/AKfycbw5nY9SpY5snpsxc-a8cM-U4KAjjeHBG5cUumJlcF6Cl7Ig5dpuFcxwUPKb3xVku2Rphg/exec',
    sheetUrl: 'https://docs.google.com/spreadsheets/d/1LFONpSPtXHPJa9gB0MhdrNBUGSEHs6nZHtxRKCCMkQk/export?format=csv',
    
    // Fallback/Initial mock votes (used if spreadsheet is empty or offline)
    votes: {
      bibimbap: 18,
      pork_cutlet: 24,
      gukbap: 32,
      salad: 12
    },
    
    menuNames: {
      bibimbap: '비빔밥',
      pork_cutlet: '돈까스',
      gukbap: '국밥',
      salad: '샐러드'
    },
    
    menuIcons: {
      bibimbap: '🍲',
      pork_cutlet: '🍛',
      gukbap: '🥘',
      salad: '🥗'
    },
    
    // Map sheet values to English state keys
    menuMapping: {
      '비빔밥': 'bibimbap', 'bibimbap': 'bibimbap',
      '돈까스': 'pork_cutlet', 'pork_cutlet': 'pork_cutlet',
      '국밥': 'gukbap', 'gukbap': 'gukbap',
      '샐러드': 'salad', 'salad': 'salad'
    },
    
    // Set of unique vote keys already rendered in the log to prevent duplicates
    processedVotes: new Set()
  };

  // DOM Elements
  const menuCards = document.querySelectorAll('.menu-card');
  const voteBtn = document.getElementById('vote-btn');
  const totalCountEl = document.getElementById('total-count');
  const activityList = document.getElementById('activity-list');
  const toastContainer = document.getElementById('toast-container');
  const syncStatusText = document.getElementById('sync-status');
  const syncStatusIndicator = document.querySelector('.live-indicator');
  
  // Nickname input elements
  const voterNameInput = document.getElementById('voter-name');
  const charCountEl = document.getElementById('char-count');

  // Modal elements
  const settingsToggle = document.getElementById('settings-toggle');
  const settingsModal = document.getElementById('settings-modal');
  const modalClose = document.getElementById('modal-close');
  const saveSettingsBtn = document.getElementById('save-settings');
  const scriptUrlInput = document.getElementById('script-url');

  // Anonymous Nicknames for Real-time fallback Simulator
  const nicknames = [
    '배고픈 직장인', '뜨끈한 국밥러', '맛점 사냥꾼', '다이어터', 
    '돈까스 매니아', '초록색 웰빙족', '비빔밥 마스터', '오늘 뭐먹지', 
    '신입사원 김 대리', '부장님의 선택', '칼퇴 희망러', '미식가 토끼'
  ];

  // Initialize UI & Settings
  scriptUrlInput.value = state.scriptUrl;
  checkVotedStatus();
  updateResults();
  
  // Initial Sync from Google Sheet
  fetchGoogleSheetVotes();
  
  // Start Polling Loop (Every 5 seconds)
  const pollingInterval = setInterval(fetchGoogleSheetVotes, 5000);

  // Fallback simulator (only active if not synced with sheet data)
  let localSimulationActive = true;
  function startLocalSimulation() {
    if (!localSimulationActive) return;
    const nextTimeout = Math.floor(Math.random() * 5000) + 4000;
    
    setTimeout(() => {
      if (!localSimulationActive) return;
      
      const keys = Object.keys(state.votes);
      const randomMenu = keys[Math.floor(Math.random() * keys.length)];
      state.votes[randomMenu]++;
      
      const randomName = nicknames[Math.floor(Math.random() * nicknames.length)];
      const emoji = state.menuIcons[randomMenu];
      const menuName = state.menuNames[randomMenu];
      
      updateResults();
      addActivityLog(`<strong>${randomName}</strong>님이 <strong>${emoji} ${menuName}</strong>에 투표했습니다! (시뮬레이션)`);
      
      startLocalSimulation();
    }, nextTimeout);
  }
  
  // Start the background simulation as a filler
  startLocalSimulation();

  // Check if User already voted from LocalStorage
  function checkVotedStatus() {
    const savedVote = localStorage.getItem('lunch_vote_voted_menu');
    const savedName = localStorage.getItem('lunch_vote_voter_name');
    
    if (savedVote) {
      state.userVoted = true;
      state.selectedMenu = savedVote;
      state.voterName = savedName || '나';
      
      // Select the card visually
      const card = document.querySelector(`.menu-card[data-menu="${savedVote}"]`);
      if (card) card.classList.add('selected');
      
      // Disable editing inputs
      voterNameInput.value = state.voterName;
      voterNameInput.setAttribute('disabled', 'true');
      charCountEl.textContent = state.voterName.length;
      
      document.querySelector('.selection-card-container').classList.add('voted-success-state');
      voteBtn.setAttribute('disabled', 'true');
      voteBtn.querySelector('span').textContent = '이미 투표를 마쳤습니다! ✓';
    }
  }

  // Input Field change validation
  voterNameInput.addEventListener('input', (e) => {
    state.voterName = e.target.value.trim();
    charCountEl.textContent = e.target.value.length;
    validateVoteForm();
  });

  // Menu Selection Handlers
  menuCards.forEach(card => {
    card.addEventListener('click', () => {
      if (state.userVoted) return;

      const menu = card.getAttribute('data-menu');
      menuCards.forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      state.selectedMenu = menu;
      
      validateVoteForm();
    });
  });

  function validateVoteForm() {
    if (state.selectedMenu && state.voterName.length > 0) {
      voteBtn.removeAttribute('disabled');
    } else {
      voteBtn.setAttribute('disabled', 'true');
    }
  }

  // Handle Vote Submission
  voteBtn.addEventListener('click', async () => {
    if (state.userVoted || !state.selectedMenu || !state.voterName) return;

    // Lock UI immediately
    state.userVoted = true;
    voteBtn.setAttribute('disabled', 'true');
    voterNameInput.setAttribute('disabled', 'true');
    voteBtn.querySelector('span').textContent = '투표 전송 중... ⏳';
    document.querySelector('.selection-card-container').classList.add('voted-success-state');

    // Save vote info to local storage
    localStorage.setItem('lunch_vote_voted_menu', state.selectedMenu);
    localStorage.setItem('lunch_vote_voter_name', state.voterName);

    // Prepare payload
    const payload = {
      menu: state.menuNames[state.selectedMenu],
      voter: state.voterName
    };

    // If Apps Script URL is set, write to Spreadsheet!
    if (state.scriptUrl) {
      try {
        const response = await fetch(state.scriptUrl, {
          method: 'POST',
          mode: 'no-cors', // standard Apps Script POST behavior requires CORS bypass
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload)
        });

        showToast(`🎉 스프레드시트에 투표가 성공적으로 전송되었습니다!`, 'success');
        voteBtn.querySelector('span').textContent = '투표 완료! ✓';
        
        // Instant update
        setTimeout(fetchGoogleSheetVotes, 1500);
      } catch (err) {
        console.error('Error posting vote to Apps Script:', err);
        showToast('⚠️ 전송 오류! 로컬 데이터로 임시 저장되었습니다.', 'warning');
        voteBtn.querySelector('span').textContent = '로컬 저장 완료! ✓';
        
        // Fallback to local increment
        state.votes[state.selectedMenu]++;
        updateResults();
      }
    } else {
      // Local fallback submission
      state.votes[state.selectedMenu]++;
      updateResults();
      addActivityLog(`나(<strong>${state.voterName}</strong>)님이 <strong>${state.menuIcons[state.selectedMenu]} ${state.menuNames[state.selectedMenu]}</strong>에 투표했습니다! (로컬 저장)`);
      showToast(`🎉 로컬 투표 완료! (시트에 투표하려면 설정을 통해 API를 연결하세요)`, 'success');
      voteBtn.querySelector('span').textContent = '투표 완료! ✓';
    }
  });

  // Fetch & Sync votes from Google Sheets
  async function fetchGoogleSheetVotes() {
    try {
      const response = await fetch(`${state.sheetUrl}&t=${new Date().getTime()}`); // Cache-busting URL
      if (!response.ok) throw new Error('Network response not ok');
      const csvText = await response.text();
      
      const parsedData = parseCSV(csvText);
      
      // If we got valid data, override simulation votes
      if (parsedData.length > 0) {
        localSimulationActive = false; // Disable local random increment filler
        
        // Reset local vote counts
        const newVotes = { bibimbap: 0, pork_cutlet: 0, gukbap: 0, salad: 0 };
        
        parsedData.forEach(row => {
          const rawMenu = row.menu ? row.menu.toLowerCase().trim() : '';
          const mappedKey = state.menuMapping[rawMenu] || state.menuMapping[row.menu];
          
          if (mappedKey) {
            newVotes[mappedKey]++;
            
            // Add new voting activity notifications dynamically
            const voteKey = `${row.timestamp}_${row.voter}_${mappedKey}`;
            if (!state.processedVotes.has(voteKey)) {
              state.processedVotes.add(voteKey);
              
              // Don't flood on initial load
              if (state.processedVotes.size > parsedData.length - 3) {
                const voter = row.voter || '익명의 미식가';
                const emoji = state.menuIcons[mappedKey];
                const menuName = state.menuNames[mappedKey];
                addActivityLog(`<strong>${voter}</strong>님이 <strong>${emoji} ${menuName}</strong>에 투표했습니다!`);
              }
            }
          }
        });
        
        state.votes = newVotes;
        
        // Update Sync UI status
        syncStatusText.textContent = 'SPREADSHEET ACTIVE';
        syncStatusText.style.color = '#10b981';
        syncStatusIndicator.style.backgroundColor = '#10b981';
      } else {
        // Empty sheet but success
        syncStatusText.textContent = 'SHEET ACTIVE (EMPTY DATA)';
        syncStatusText.style.color = '#f59e0b';
        syncStatusIndicator.style.backgroundColor = '#f59e0b';
      }
      
      updateResults();
    } catch (err) {
      console.warn('Google Sheet polling failed/blocked. Running in local simulation mode.', err);
      
      // Update status indicator to Local/Offline Mode
      syncStatusText.textContent = 'LOCAL OFFLINE';
      syncStatusText.style.color = '#64748b';
      syncStatusIndicator.style.backgroundColor = '#64748b';
    }
  }

  // Standard CSV Parser Helper
  function parseCSV(text) {
    const lines = text.split(/\r?\n/);
    if (lines.length < 2) return [];
    
    // Parse Headers
    const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
    const results = [];
    
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      
      const values = [];
      let current = '';
      let inQuotes = false;
      
      for (let c = 0; c < line.length; c++) {
        const char = line[c];
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
          values.push(current.trim().replace(/^"|"$/g, ''));
          current = '';
        } else {
          current += char;
        }
      }
      values.push(current.trim().replace(/^"|"$/g, ''));
      
      if (values.length === headers.length) {
        const obj = {};
        headers.forEach((header, idx) => {
          obj[header] = values[idx];
        });
        results.push(obj);
      }
    }
    return results;
  }

  // Update Progress bars and Leaders
  function updateResults() {
    const totalVotes = Object.values(state.votes).reduce((sum, current) => sum + current, 0);
    totalCountEl.textContent = totalVotes.toLocaleString();

    Object.keys(state.votes).forEach(menu => {
      const count = state.votes[menu];
      const percent = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;

      const countEl = document.getElementById(`count-${menu}`);
      const percentEl = document.getElementById(`percent-${menu}`);
      const barEl = document.getElementById(`bar-${menu}`);

      if (countEl) countEl.textContent = `${count}표`;
      if (percentEl) percentEl.textContent = `${percent}%`;
      if (barEl) barEl.style.width = `${percent}%`;
    });

    // Crown selection for leading menu
    let leadingMenu = null;
    let maxVotes = -1;
    let isTie = false;

    Object.keys(state.votes).forEach(menu => {
      const count = state.votes[menu];
      if (count > maxVotes) {
        maxVotes = count;
        leadingMenu = menu;
        isTie = false;
      } else if (count === maxVotes) {
        isTie = true;
      }
    });

    document.querySelectorAll('.result-item').forEach(item => {
      item.classList.remove('leading');
    });

    if (leadingMenu && !isTie && maxVotes > 0) {
      const leaderItem = document.querySelector(`.result-item[data-menu="${leadingMenu}"]`);
      if (leaderItem) {
        leaderItem.classList.add('leading');
      }
    }
  }

  // Activity Log Adding Helper
  function addActivityLog(message, type = 'normal') {
    const placeholder = activityList.querySelector('.activity-placeholder');
    if (placeholder) placeholder.remove();

    const logItem = document.createElement('div');
    logItem.className = `activity-item ${type}`;
    
    const time = new Date().toLocaleTimeString('ko-KR', { 
      hour: '2-digit', 
      minute: '2-digit', 
      second: '2-digit',
      hour12: false
    });
    
    logItem.innerHTML = `<span style="font-weight: 500; font-family: monospace; color: var(--text-muted); margin-right: 6px;">[${time}]</span> ${message}`;
    activityList.appendChild(logItem);
    activityList.scrollTop = activityList.scrollHeight;

    if (activityList.children.length > 20) {
      activityList.removeChild(activityList.firstChild);
    }
  }

  // Toast System Function
  function showToast(message, type = '') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    toastContainer.appendChild(toast);
    
    setTimeout(() => {
      toast.classList.add('fade-out');
      toast.addEventListener('animationend', () => {
        toast.remove();
      });
    }, 4000);
  }

  // --- Modal Logic ---
  settingsToggle.addEventListener('click', () => {
    settingsModal.classList.add('open');
  });

  const closeModal = () => {
    settingsModal.classList.remove('open');
  };

  modalClose.addEventListener('click', closeModal);
  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) closeModal();
  });

  // Save Settings Click Handler
  saveSettingsBtn.addEventListener('click', () => {
    const newScriptUrl = scriptUrlInput.value.trim();
    
    state.scriptUrl = newScriptUrl;
    localStorage.setItem('lunch_vote_script_url', newScriptUrl);
    
    showToast('💾 연동 설정이 성공적으로 저장되었습니다!', 'success');
    closeModal();

    // Trigger immediate refresh of votes
    fetchGoogleSheetVotes();
  });
});
