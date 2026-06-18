(() => {
  "use strict";

  const ROWS = 9;
  const COLS = 9;
  const MINE_TOTAL = 10;

  const boardElement = document.querySelector("#board");
  const mineCountElement = document.querySelector("#mine-count");
  const timerElement = document.querySelector("#timer");
  const resetButton = document.querySelector("#reset-button");
  const faceElement = document.querySelector("#face");
  const statusElement = document.querySelector("#status");

  let board = [];
  let firstMove = true;
  let gameOver = false;
  let flags = 0;
  let revealed = 0;
  let elapsed = 0;
  let timerId = null;
  let longPressTimer = null;
  let longPressTriggered = false;

  function createCell(row, col) {
    return {
      row,
      col,
      mine: false,
      revealed: false,
      flagged: false,
      adjacent: 0,
      element: null,
    };
  }

  function resetGame() {
    stopTimer();
    board = Array.from({ length: ROWS }, (_, row) =>
      Array.from({ length: COLS }, (_, col) => createCell(row, col)),
    );
    firstMove = true;
    gameOver = false;
    flags = 0;
    revealed = 0;
    elapsed = 0;
    faceElement.textContent = "🙂";
    statusElement.textContent = "点击任意格子开始";
    statusElement.className = "status";
    timerElement.textContent = "000";
    updateMineCounter();
    renderBoard();
  }

  function renderBoard() {
    boardElement.replaceChildren();
    board.flat().forEach((cell) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "cell";
      button.dataset.row = cell.row;
      button.dataset.col = cell.col;
      button.setAttribute("role", "gridcell");
      button.setAttribute("aria-label", `第 ${cell.row + 1} 行，第 ${cell.col + 1} 列，未翻开`);
      button.addEventListener("click", () => {
        if (longPressTriggered) {
          longPressTriggered = false;
          return;
        }
        revealCell(cell.row, cell.col);
      });
      button.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        toggleFlag(cell.row, cell.col);
      });
      button.addEventListener("pointerdown", (event) => {
        if (event.pointerType === "touch") {
          longPressTriggered = false;
          longPressTimer = window.setTimeout(() => {
            longPressTriggered = true;
            toggleFlag(cell.row, cell.col);
            if (navigator.vibrate) navigator.vibrate(35);
          }, 480);
        }
      });
      button.addEventListener("pointerup", cancelLongPress);
      button.addEventListener("pointercancel", cancelLongPress);
      button.addEventListener("pointerleave", cancelLongPress);
      cell.element = button;
      boardElement.append(button);
    });
  }

  function cancelLongPress() {
    if (longPressTimer) window.clearTimeout(longPressTimer);
    longPressTimer = null;
  }

  function placeMines(safeRow, safeCol) {
    const safeArea = new Set();
    forEachNeighbor(safeRow, safeCol, (neighbor) => {
      safeArea.add(`${neighbor.row},${neighbor.col}`);
    });
    safeArea.add(`${safeRow},${safeCol}`);

    const candidates = board
      .flat()
      .filter((cell) => !safeArea.has(`${cell.row},${cell.col}`));

    for (let index = candidates.length - 1; index > 0; index -= 1) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [candidates[index], candidates[randomIndex]] = [candidates[randomIndex], candidates[index]];
    }

    candidates.slice(0, MINE_TOTAL).forEach((cell) => {
      cell.mine = true;
    });

    board.flat().forEach((cell) => {
      if (!cell.mine) {
        let count = 0;
        forEachNeighbor(cell.row, cell.col, (neighbor) => {
          if (neighbor.mine) count += 1;
        });
        cell.adjacent = count;
      }
    });
  }

  function forEachNeighbor(row, col, callback) {
    for (let rowOffset = -1; rowOffset <= 1; rowOffset += 1) {
      for (let colOffset = -1; colOffset <= 1; colOffset += 1) {
        if (rowOffset === 0 && colOffset === 0) continue;
        const nextRow = row + rowOffset;
        const nextCol = col + colOffset;
        if (nextRow >= 0 && nextRow < ROWS && nextCol >= 0 && nextCol < COLS) {
          callback(board[nextRow][nextCol]);
        }
      }
    }
  }

  function revealCell(row, col) {
    if (gameOver) return;
    const cell = board[row][col];
    if (cell.revealed || cell.flagged) return;

    if (firstMove) {
      placeMines(row, col);
      firstMove = false;
      statusElement.textContent = "小心判断，雷区已经布好";
      startTimer();
    }

    if (cell.mine) {
      cell.revealed = true;
      cell.element.classList.add("revealed", "mine", "exploded");
      cell.element.textContent = "💣";
      loseGame();
      return;
    }

    const queue = [cell];
    const queued = new Set([`${row},${col}`]);
    while (queue.length > 0) {
      const current = queue.shift();
      if (current.revealed || current.flagged) continue;
      showSafeCell(current);

      if (current.adjacent === 0) {
        forEachNeighbor(current.row, current.col, (neighbor) => {
          const key = `${neighbor.row},${neighbor.col}`;
          if (!neighbor.mine && !neighbor.revealed && !neighbor.flagged && !queued.has(key)) {
            queued.add(key);
            queue.push(neighbor);
          }
        });
      }
    }

    if (revealed === ROWS * COLS - MINE_TOTAL) winGame();
  }

  function showSafeCell(cell) {
    cell.revealed = true;
    revealed += 1;
    cell.element.classList.add("revealed");
    cell.element.disabled = true;
    if (cell.adjacent > 0) {
      cell.element.textContent = cell.adjacent;
      cell.element.dataset.number = cell.adjacent;
      cell.element.setAttribute("aria-label", `${cell.adjacent} 个相邻地雷`);
    } else {
      cell.element.setAttribute("aria-label", "空白安全格");
    }
  }

  function toggleFlag(row, col) {
    if (gameOver) return;
    const cell = board[row][col];
    if (cell.revealed) return;

    if (!cell.flagged && flags >= MINE_TOTAL) {
      statusElement.textContent = "旗子已经用完啦";
      return;
    }

    cell.flagged = !cell.flagged;
    flags += cell.flagged ? 1 : -1;
    cell.element.classList.toggle("flagged", cell.flagged);
    cell.element.setAttribute(
      "aria-label",
      `第 ${row + 1} 行，第 ${col + 1} 列，${cell.flagged ? "已插旗" : "未翻开"}`,
    );
    updateMineCounter();
  }

  function winGame() {
    gameOver = true;
    stopTimer();
    faceElement.textContent = "😎";
    statusElement.textContent = `漂亮！你用 ${elapsed} 秒清空了雷区`;
    statusElement.className = "status won";
    board.flat().forEach((cell) => {
      if (cell.mine && !cell.flagged) {
        cell.flagged = true;
        cell.element.classList.add("flagged");
      }
    });
    flags = MINE_TOTAL;
    updateMineCounter();
  }

  function loseGame() {
    gameOver = true;
    stopTimer();
    faceElement.textContent = "😵";
    statusElement.textContent = "踩到地雷了，再试一次吧";
    statusElement.className = "status lost";
    board.flat().forEach((cell) => {
      if (cell.mine && !cell.revealed && !cell.flagged) {
        cell.element.classList.add("revealed", "mine");
        cell.element.textContent = "💣";
      } else if (cell.flagged && !cell.mine) {
        cell.element.classList.add("wrong-flag");
      }
    });
  }

  function updateMineCounter() {
    mineCountElement.textContent = String(MINE_TOTAL - flags).padStart(3, "0");
  }

  function startTimer() {
    stopTimer();
    timerId = window.setInterval(() => {
      elapsed = Math.min(elapsed + 1, 999);
      timerElement.textContent = String(elapsed).padStart(3, "0");
    }, 1000);
  }

  function stopTimer() {
    if (timerId) window.clearInterval(timerId);
    timerId = null;
  }

  resetButton.addEventListener("click", resetGame);
  resetGame();
})();
