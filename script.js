/**
 * Intermediate Number Guessing Game Engine
 * Vanilla JavaScript implementation with Web Audio API sound effects,
 * LocalStorage high score tracking, timer countdown, and Canvas Confetti.
 */

document.addEventListener("DOMContentLoaded", () => {
  // ==========================================
  // Game State Configuration & Constants
  // ==========================================
  const DIFFICULTY_RANGES = {
    easy: { min: 1, max: 50, label: "Easy (1 - 50)" },
    medium: { min: 1, max: 100, label: "Medium (1 - 100)" },
    hard: { min: 1, max: 500, label: "Hard (1 - 500)" },
  };

  const INITIAL_SCORE = 100;
  const SCORE_PENALTY = 10;
  const INITIAL_TIMER_SECONDS = 60;

  let currentDifficulty = "medium";
  let targetNumber = 0;
  let attempts = 0;
  let score = INITIAL_SCORE;
  let timeLeft = INITIAL_TIMER_SECONDS;
  let timerInterval = null;
  let isGameActive = false;
  let soundEnabled = true;
  let historyLog = [];

  // ==========================================
  // DOM Element References
  // ==========================================
  const elements = {
    appTitle: document.getElementById("app-title"),
    difficultySelect: document.getElementById("difficulty-select"),
    instructionsText: document.getElementById("instructions-text"),
    guessInput: document.getElementById("guess-input"),
    guessBtn: document.getElementById("guess-btn"),
    guessForm: document.getElementById("guess-form"),
    decrementBtn: document.getElementById("decrement-btn"),
    incrementBtn: document.getElementById("increment-btn"),
    messageArea: document.getElementById("message-area"),
    messageText: document.getElementById("message-text"),
    timerDisplay: document.getElementById("timer-display"),
    timerProgress: document.getElementById("timer-progress"),
    scoreDisplay: document.getElementById("score-display"),
    highScoreDisplay: document.getElementById("high-score-display"),
    attemptsDisplay: document.getElementById("attempts-display"),
    restartBtn: document.getElementById("restart-btn"),
    audioToggleBtn: document.getElementById("audio-toggle-btn"),
    themeToggleBtn: document.getElementById("theme-toggle-btn"),
    historyToggleBtn: document.getElementById("history-toggle-btn"),
    historyCountBadge: document.getElementById("history-count-badge"),
    historySection: document.getElementById("history-section"),
    historyList: document.getElementById("history-list"),
    gameCard: document.querySelector(".game-card"),

    // Modal elements
    gameModal: document.getElementById("game-modal"),
    modalIcon: document.getElementById("modal-icon"),
    modalTitle: document.getElementById("modal-title"),
    modalDesc: document.getElementById("modal-desc"),
    modalTargetNumber: document.getElementById("modal-target-number"),
    modalFinalScore: document.getElementById("modal-final-score"),
    modalFinalAttempts: document.getElementById("modal-final-attempts"),
    modalTimeUsed: document.getElementById("modal-time-used"),
    modalRestartBtn: document.getElementById("modal-restart-btn"),

    // Confetti Canvas
    confettiCanvas: document.getElementById("confetti-canvas"),
  };

  // ==========================================
  // Web Audio API Sound Generator
  // ==========================================
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

  function playSound(type) {
    if (!soundEnabled || !audioCtx) return;

    // Resume context if suspended by browser autoplay policy
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }

    const now = audioCtx.currentTime;

    switch (type) {
      case "click": {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.05);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.05);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.05);
        break;
      }

      case "wrong": {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.linearRampToValueAtTime(140, now + 0.2);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.2);
        break;
      }

      case "win": {
        const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
        notes.forEach((freq, idx) => {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          const startTime = now + idx * 0.09;
          osc.type = "triangle";
          osc.frequency.setValueAtTime(freq, startTime);
          gain.gain.setValueAtTime(0.25, startTime);
          gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.3);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(startTime);
          osc.stop(startTime + 0.3);
        });
        break;
      }

      case "gameover": {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(180, now);
        osc.frequency.linearRampToValueAtTime(90, now + 0.4);
        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.4);
        break;
      }

      case "tick": {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(600, now);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.03);
        break;
      }
    }
  }

  // ==========================================
  // LocalStorage Helper Functions
  // ==========================================
  function getHighScoreKey() {
    return `guessify_highscore_${currentDifficulty}`;
  }

  function loadHighScore() {
    const saved = localStorage.getItem(getHighScoreKey());
    return saved ? parseInt(saved, 10) : 0;
  }

  function updateHighScoreDisplay() {
    const best = loadHighScore();
    elements.highScoreDisplay.textContent = `Best: ${best}`;
  }

  function saveHighScoreIfRecord(finalScore) {
    const currentBest = loadHighScore();
    if (finalScore > currentBest) {
      localStorage.setItem(getHighScoreKey(), finalScore.toString());
      updateHighScoreDisplay();
      return true;
    }
    return false;
  }

  // Theme LocalStorage Persistence
  function initTheme() {
    const savedTheme = localStorage.getItem("guessify_theme") || "dark";
    document.documentElement.setAttribute("data-theme", savedTheme);
    elements.themeToggleBtn.querySelector(".icon").textContent =
      savedTheme === "dark" ? "🌙" : "☀️";
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme");
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("guessify_theme", next);
    elements.themeToggleBtn.querySelector(".icon").textContent =
      next === "dark" ? "🌙" : "☀️";
    playSound("click");
  }

  // ==========================================
  // Core Game Initialization & Reset
  // ==========================================
  function initGame() {
    // Stop any existing timer
    if (timerInterval) {
      clearInterval(timerInterval);
    }

    currentDifficulty = elements.difficultySelect.value;
    const config = DIFFICULTY_RANGES[currentDifficulty];

    // Generate Secret Random Number
    targetNumber =
      Math.floor(Math.random() * (config.max - config.min + 1)) + config.min;
    console.log(
      `[Dev Hint] Secret Number for (${currentDifficulty}):`,
      targetNumber,
    );

    // Reset State Variables
    attempts = 0;
    score = INITIAL_SCORE;
    timeLeft = INITIAL_TIMER_SECONDS;
    isGameActive = true;
    historyLog = [];

    // Update UI Controls
    elements.guessInput.value = "";
    elements.guessInput.min = config.min;
    elements.guessInput.max = config.max;
    elements.guessInput.disabled = false;
    elements.guessBtn.disabled = false;
    elements.decrementBtn.disabled = false;
    elements.incrementBtn.disabled = false;

    // Update Display Stats
    elements.scoreDisplay.textContent = score;
    elements.attemptsDisplay.textContent = attempts;
    elements.timerDisplay.innerHTML = `${timeLeft}<span class="unit">s</span>`;
    elements.timerProgress.style.width = "100%";
    elements.timerProgress.className = "progress-bar";

    // Instructions
    elements.instructionsText.innerHTML = `💡 I've picked a secret number between <strong>${config.min}</strong> and <strong>${config.max}</strong>. Enter your guess below!`;

    // Clear message
    hideMessage();

    // History UI update
    renderHistory();
    updateHighScoreDisplay();

    // Hide Modal if open
    elements.gameModal.classList.add("hidden");

    // Start Timer Interval
    startTimer();
  }

  // ==========================================
  // Timer Countdown Logic
  // ==========================================
  function startTimer() {
    timerInterval = setInterval(() => {
      if (!isGameActive) return;

      timeLeft--;
      elements.timerDisplay.innerHTML = `${timeLeft}<span class="unit">s</span>`;

      // Update timer progress bar
      const percentage = (timeLeft / INITIAL_TIMER_SECONDS) * 100;
      elements.timerProgress.style.width = `${percentage}%`;

      if (timeLeft <= 15 && timeLeft > 5) {
        elements.timerProgress.classList.add("warning");
        playSound("tick");
      } else if (timeLeft <= 5 && timeLeft > 0) {
        elements.timerProgress.classList.remove("warning");
        elements.timerProgress.classList.add("critical");
        playSound("tick");
      } else if (timeLeft <= 0) {
        handleTimeOver();
      }
    }, 1000);
  }

  function handleTimeOver() {
    isGameActive = false;
    clearInterval(timerInterval);
    playSound("gameover");

    // Disable Inputs
    elements.guessInput.disabled = true;
    elements.guessBtn.disabled = true;
    elements.decrementBtn.disabled = true;
    elements.incrementBtn.disabled = true;

    // Feedback Message
    showMessage("⏰ Game Over! Time has expired.", "error");

    // Show Modal
    showEndModal({
      icon: "⏰",
      title: "Time Expired!",
      desc: `Game Over! The correct secret number was ${targetNumber}.`,
      isWin: false,
    });
  }

  // ==========================================
  // Guess Handler & Validation
  // ==========================================
  function handleGuess() {
    if (!isGameActive) return;

    const rawValue = elements.guessInput.value.trim();
    const config = DIFFICULTY_RANGES[currentDifficulty];

    // Validation 1: Prevent Empty Input
    if (rawValue === "") {
      showMessage("⚠️ Please enter a number before guessing!", "warning");
      triggerShakeAnimation();
      playSound("wrong");
      return;
    }

    // Validation 2: Ensure Numeric Value
    const guessNum = parseInt(rawValue, 10);
    if (isNaN(guessNum)) {
      showMessage("⚠️ Invalid input! Please enter a valid integer.", "warning");
      triggerShakeAnimation();
      playSound("wrong");
      return;
    }

    // Validation 3: Ensure Within Selected Difficulty Range
    if (guessNum < config.min || guessNum > config.max) {
      showMessage(
        `⚠️ Guess out of bounds! Must be between ${config.min} and ${config.max}.`,
        "warning",
      );
      triggerShakeAnimation();
      playSound("wrong");
      return;
    }

    // Process Valid Guess
    attempts++;
    elements.attemptsDisplay.textContent = attempts;

    // Check guess against target
    if (guessNum === targetNumber) {
      handleWin();
    } else if (guessNum > targetNumber) {
      handleIncorrectGuess(guessNum, "high");
    } else {
      handleIncorrectGuess(guessNum, "low");
    }

    // Clear input for next turn
    elements.guessInput.value = "";
    elements.guessInput.focus();
  }

  function handleIncorrectGuess(guessNum, direction) {
    // Deduct Score
    score = Math.max(0, score - SCORE_PENALTY);
    elements.scoreDisplay.textContent = score;

    // Calculate proximity hint
    const diff = Math.abs(guessNum - targetNumber);
    const range = DIFFICULTY_RANGES[currentDifficulty].max;
    let proximityHint = "";
    if (diff <= Math.max(2, Math.floor(range * 0.04))) {
      proximityHint = " 🔥 Burning Hot!";
    } else if (diff <= Math.max(5, Math.floor(range * 0.1))) {
      proximityHint = " ♨️ Warm!";
    } else {
      proximityHint = " ❄️ Cold!";
    }

    const messageStr =
      direction === "high"
        ? `📈 Too High! Try a smaller number.${proximityHint}`
        : `📉 Too Low! Try a larger number.${proximityHint}`;

    showMessage(messageStr, "info");
    triggerShakeAnimation();
    playSound("wrong");

    // Add to history
    logHistory(
      guessNum,
      direction === "high" ? "Too High" : "Too Low",
      direction,
    );
  }

  function handleWin() {
    isGameActive = false;
    clearInterval(timerInterval);
    playSound("win");

    // Disable controls
    elements.guessInput.disabled = true;
    elements.guessBtn.disabled = true;
    elements.decrementBtn.disabled = true;
    elements.incrementBtn.disabled = true;

    // Save High Score
    const isNewRecord = saveHighScoreIfRecord(score);

    // Message
    showMessage("🎉 Congratulations! You guessed the number.", "success");
    logHistory(targetNumber, "Correct!", "correct");

    // Trigger Canvas Confetti
    launchConfetti();

    // Show Victory Modal
    showEndModal({
      icon: isNewRecord ? "🏆" : "🎉",
      title: isNewRecord ? "New High Score!" : "Congratulations!",
      desc: isNewRecord
        ? `Sensational! You set a new record of ${score} pts!`
        : "You successfully guessed the secret number.",
      isWin: true,
    });
  }

  // ==========================================
  // Feedback Messages & Animations
  // ==========================================
  function showMessage(text, type = "info") {
    elements.messageText.textContent = text;
    elements.messageArea.className = `message-area ${type}`;
    elements.messageArea.classList.remove("hidden");
  }

  function hideMessage() {
    elements.messageArea.classList.add("hidden");
  }

  function triggerShakeAnimation() {
    elements.gameCard.classList.remove("shake-anim");
    // Force reflow
    void elements.gameCard.offsetWidth;
    elements.gameCard.classList.add("shake-anim");
  }

  // ==========================================
  // Guess History Engine
  // ==========================================
  function logHistory(guessVal, statusText, statusType) {
    historyLog.unshift({ val: guessVal, text: statusText, type: statusType });
    renderHistory();
  }

  function renderHistory() {
    elements.historyCountBadge.textContent = historyLog.length;
    elements.historyList.innerHTML = "";

    historyLog.forEach((item) => {
      const li = document.createElement("li");
      li.className = "history-item";
      li.innerHTML = `
        <span class="history-guess-val">Guess: ${item.val}</span>
        <span class="history-status-badge ${item.type}">${item.text}</span>
      `;
      elements.historyList.appendChild(li);
    });
  }

  // ==========================================
  // Modal Popup Manager
  // ==========================================
  function showEndModal({ icon, title, desc }) {
    elements.modalIcon.textContent = icon;
    elements.modalTitle.textContent = title;
    elements.modalDesc.textContent = desc;

    elements.modalTargetNumber.textContent = targetNumber;
    elements.modalFinalScore.textContent = score;
    elements.modalFinalAttempts.textContent = attempts;

    const timeUsedSeconds = INITIAL_TIMER_SECONDS - timeLeft;
    elements.modalTimeUsed.textContent = `${timeUsedSeconds}s`;

    // Display modal after a slight delay
    setTimeout(() => {
      elements.gameModal.classList.remove("hidden");
    }, 400);
  }

  // ==========================================
  // Confetti Particle System
  // ==========================================
  function launchConfetti() {
    const canvas = elements.confettiCanvas;
    const ctx = canvas.getContext("2d");
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const particles = [];
    const colors = [
      "#818cf8",
      "#6366f1",
      "#a855f7",
      "#ec4899",
      "#10b981",
      "#f59e0b",
    ];

    for (let i = 0; i < 120; i++) {
      particles.push({
        x: canvas.width / 2,
        y: canvas.height / 2,
        vx: (Math.random() - 0.5) * 16,
        vy: (Math.random() - 0.7) * 16,
        size: Math.random() * 8 + 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * 360,
        rSpeed: (Math.random() - 0.5) * 10,
        opacity: 1,
      });
    }

    let startTime = Date.now();

    function render() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const elapsed = Date.now() - startTime;

      particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.35; // Gravity
        p.rotation += p.rSpeed;
        p.opacity = Math.max(0, 1 - elapsed / 3000);

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.globalAlpha = p.opacity;
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      });

      if (elapsed < 3000) {
        requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }

    requestAnimationFrame(render);
  }

  // ==========================================
  // Event Listeners
  // ==========================================
  // Form submit
  elements.guessForm.addEventListener("submit", (e) => {
    e.preventDefault();
    handleGuess();
  });

  // Step +/- Buttons
  elements.decrementBtn.addEventListener("click", () => {
    playSound("click");
    const cur =
      parseInt(elements.guessInput.value, 10) ||
      DIFFICULTY_RANGES[currentDifficulty].min;
    if (cur > DIFFICULTY_RANGES[currentDifficulty].min) {
      elements.guessInput.value = cur - 1;
    }
  });

  elements.incrementBtn.addEventListener("click", () => {
    playSound("click");
    const cur =
      parseInt(elements.guessInput.value, 10) ||
      DIFFICULTY_RANGES[currentDifficulty].min - 1;
    if (cur < DIFFICULTY_RANGES[currentDifficulty].max) {
      elements.guessInput.value = cur + 1;
    }
  });

  // Difficulty change -> Automatic restart
  elements.difficultySelect.addEventListener("change", () => {
    playSound("click");
    initGame();
  });

  // Restart Button
  elements.restartBtn.addEventListener("click", () => {
    playSound("click");
    initGame();
  });

  // Modal Restart Button
  elements.modalRestartBtn.addEventListener("click", () => {
    playSound("click");
    initGame();
  });

  // Theme Toggle
  elements.themeToggleBtn.addEventListener("click", toggleTheme);

  // Sound Toggle
  elements.audioToggleBtn.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    elements.audioToggleBtn.querySelector(".icon").textContent = soundEnabled
      ? "🔊"
      : "🔇";
    if (soundEnabled) playSound("click");
  });

  // History Drawer Toggle
  elements.historyToggleBtn.addEventListener("click", () => {
    playSound("click");
    elements.historySection.classList.toggle("hidden");
    const isHidden = elements.historySection.classList.contains("hidden");
    elements.historyToggleBtn.querySelector("span:first-child").textContent =
      isHidden ? "Show History" : "Hide History";
  });

  // Window Resize canvas handler
  window.addEventListener("resize", () => {
    if (elements.confettiCanvas) {
      elements.confettiCanvas.width = window.innerWidth;
      elements.confettiCanvas.height = window.innerHeight;
    }
  });

  // Hotkeys: 'r' to restart
  document.addEventListener("keydown", (e) => {
    if (e.key === "r" || e.key === "R") {
      if (document.activeElement !== elements.guessInput) {
        initGame();
      }
    }
  });

  // Initialize App
  initTheme();
  initGame();
});
