import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  Calculator,
  X,
  Minus,
  Copy,
  Check,
  RotateCcw,
  Delete,
  GripHorizontal,
  Sparkles,
  EyeOff
} from "lucide-react";
import "./FloatingCalculator.css";

/**
 * Safe, robust mathematical expression evaluator.
 * Evaluates standard arithmetic (+, -, *, /, %) with correct operator precedence.
 * Does NOT use eval() to avoid security risks and bundler warnings.
 */
function safeEvaluate(expr) {
  if (!expr || typeof expr !== "string") return 0;
  const sanitized = expr
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .trim();

  if (!sanitized) return 0;
  if (!/^[\d\s+\-*/%().]+$/.test(sanitized)) {
    throw new Error("Invalid expression");
  }

  // Tokenize numbers and operators
  const tokens = [];
  const regex = /\d+(\.\d+)?|[+\-*/%()]/g;
  let match;
  while ((match = regex.exec(sanitized)) !== null) {
    tokens.push(match[0]);
  }

  if (tokens.length === 0) return 0;

  // Shunting-yard algorithm
  const outputQueue = [];
  const operatorStack = [];
  const precedence = { "+": 1, "-": 1, "*": 2, "/": 2, "%": 2 };

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!isNaN(token)) {
      outputQueue.push(parseFloat(token));
    } else if (token === "(") {
      operatorStack.push(token);
    } else if (token === ")") {
      while (
        operatorStack.length &&
        operatorStack[operatorStack.length - 1] !== "("
      ) {
        outputQueue.push(operatorStack.pop());
      }
      if (operatorStack[operatorStack.length - 1] === "(") {
        operatorStack.pop();
      }
    } else if (precedence[token]) {
      // Handle unary minus
      if (
        token === "-" &&
        (i === 0 || tokens[i - 1] === "(" || precedence[tokens[i - 1]])
      ) {
        if (i + 1 < tokens.length && !isNaN(tokens[i + 1])) {
          outputQueue.push(-parseFloat(tokens[i + 1]));
          i++;
          continue;
        }
      }
      while (
        operatorStack.length &&
        precedence[operatorStack[operatorStack.length - 1]] >= precedence[token]
      ) {
        outputQueue.push(operatorStack.pop());
      }
      operatorStack.push(token);
    }
  }

  while (operatorStack.length) {
    outputQueue.push(operatorStack.pop());
  }

  // Evaluate RPN
  const stack = [];
  for (const token of outputQueue) {
    if (typeof token === "number") {
      stack.push(token);
    } else {
      const b = stack.pop();
      const a = stack.pop();
      if (a === undefined || b === undefined) throw new Error("Syntax error");
      switch (token) {
        case "+":
          stack.push(a + b);
          break;
        case "-":
          stack.push(a - b);
          break;
        case "*":
          stack.push(a * b);
          break;
        case "/":
          if (b === 0) throw new Error("Div by 0");
          stack.push(a / b);
          break;
        case "%":
          stack.push(a % b);
          break;
        default:
          break;
      }
    }
  }

  if (stack.length !== 1 || isNaN(stack[0])) {
    throw new Error("Evaluation error");
  }

  // Round up to 6 decimals to eliminate IEEE-754 precision issues
  return Math.round((stack[0] + Number.EPSILON) * 1e6) / 1e6;
}

export default function FloatingCalculator() {
  // Window and visibility states
  const [isOpen, setIsOpen] = useState(false);
  const [isHidden, setIsHidden] = useState(false);
  const [copied, setCopied] = useState(false);

  // Calculation state
  const [display, setDisplay] = useState("0");
  const [formula, setFormula] = useState("");
  const [isResultState, setIsResultState] = useState(false);

  // Initial Positions
  const [iconPos, setIconPos] = useState(() => {
    try {
      const saved = localStorage.getItem("mauze_calc_icon_pos");
      if (saved) return JSON.parse(saved);
    } catch (_) {}
    return {
      x: typeof window !== "undefined" ? Math.max(16, window.innerWidth - 76) : 280,
      y: typeof window !== "undefined" ? Math.max(80, window.innerHeight - 180) : 460
    };
  });

  const [modalPos, setModalPos] = useState(() => {
    try {
      const saved = localStorage.getItem("mauze_calc_modal_pos");
      if (saved) return JSON.parse(saved);
    } catch (_) {}
    return {
      x: typeof window !== "undefined" ? Math.max(12, Math.round((window.innerWidth - 320) / 2)) : 24,
      y: typeof window !== "undefined" ? Math.max(30, Math.round((window.innerHeight - 500) / 2)) : 60
    };
  });

  // Dragging tracking refs
  const iconDragState = useRef({
    isDragging: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    hasMoved: false,
    startTime: 0
  });

  const modalDragState = useRef({
    isDragging: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    hasMoved: false
  });

  // Clamp modal when opened to ensure it is 100% visible
  const clampModalToScreen = useCallback(() => {
    if (typeof window === "undefined") return;
    const isMobile = window.innerWidth <= 480;
    const modalWidth = Math.min(320, window.innerWidth - 20);
    const modalHeight = 500;

    setModalPos((prev) => {
      if (isMobile) {
        return {
          x: Math.max(10, Math.round((window.innerWidth - modalWidth) / 2)),
          y: Math.max(20, Math.min(window.innerHeight - modalHeight - 10, Math.round((window.innerHeight - modalHeight) / 2)))
        };
      }
      const maxX = Math.max(10, window.innerWidth - modalWidth - 16);
      const maxY = Math.max(10, window.innerHeight - modalHeight - 16);
      return {
        x: Math.max(10, Math.min(maxX, prev.x)),
        y: Math.max(10, Math.min(maxY, prev.y))
      };
    });
  }, []);

  // Keep positions bounded inside screen on window resize
  useEffect(() => {
    const handleResize = () => {
      setIconPos((prev) => ({
        x: Math.max(10, Math.min(window.innerWidth - 72, prev.x)),
        y: Math.max(10, Math.min(window.innerHeight - 72, prev.y))
      }));
      setModalPos((prev) => ({
        x: Math.max(10, Math.min(window.innerWidth - 330, prev.x)),
        y: Math.max(10, Math.min(window.innerHeight - 510, prev.y))
      }));
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Keyboard shortcut listener when calculator is open
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (
        e.target.tagName === "INPUT" ||
        e.target.tagName === "TEXTAREA" ||
        e.target.isContentEditable
      ) {
        return; // Don't intercept when user is typing in form inputs
      }

      if (e.key >= "0" && e.key <= "9") {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === ".") {
        e.preventDefault();
        handleDecimal();
      } else if (e.key === "+") {
        e.preventDefault();
        handleOperator("+");
      } else if (e.key === "-") {
        e.preventDefault();
        handleOperator("−");
      } else if (e.key === "*") {
        e.preventDefault();
        handleOperator("×");
      } else if (e.key === "/") {
        e.preventDefault();
        handleOperator("÷");
      } else if (e.key === "Enter" || e.key === "=") {
        e.preventDefault();
        handleEquals();
      } else if (e.key === "Backspace") {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === "Escape") {
        e.preventDefault();
        setIsOpen(false);
      } else if (e.key.toLowerCase() === "c") {
        e.preventDefault();
        handleClearAll();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, display, formula, isResultState]);

  // Haptic feedback
  const triggerHaptic = () => {
    try {
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate(8);
      }
    } catch (_) {}
  };

  // ----------------- BULLETPROOF POINTER EVENTS FOR FLOATING ICON -----------------
  const handleIconPointerDown = (e) => {
    // Only primary button
    if (e.button !== undefined && e.button !== 0) return;

    iconDragState.current = {
      isDragging: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: iconPos.x,
      originY: iconPos.y,
      hasMoved: false,
      startTime: Date.now()
    };

    const handleWindowPointerMove = (moveEvent) => {
      if (!iconDragState.current.isDragging) return;
      const dx = moveEvent.clientX - iconDragState.current.startX;
      const dy = moveEvent.clientY - iconDragState.current.startY;

      // Threshold to distinguish tap/click from drag move
      if (
        !iconDragState.current.hasMoved &&
        (Math.abs(dx) > 6 || Math.abs(dy) > 6)
      ) {
        iconDragState.current.hasMoved = true;
      }

      if (iconDragState.current.hasMoved) {
        const maxX = Math.max(10, window.innerWidth - 68);
        const maxY = Math.max(10, window.innerHeight - 68);
        const newX = Math.max(
          10,
          Math.min(maxX, iconDragState.current.originX + dx)
        );
        const newY = Math.max(
          10,
          Math.min(maxY, iconDragState.current.originY + dy)
        );

        setIconPos({ x: newX, y: newY });
      }
    };

    const handleWindowPointerUp = () => {
      if (!iconDragState.current.isDragging) return;
      iconDragState.current.isDragging = false;

      window.removeEventListener("pointermove", handleWindowPointerMove);
      window.removeEventListener("pointerup", handleWindowPointerUp);
      window.removeEventListener("pointercancel", handleWindowPointerUp);

      const elapsed = Date.now() - iconDragState.current.startTime;

      // Pure tap / click (did not drag)
      if (!iconDragState.current.hasMoved && elapsed < 600) {
        triggerHaptic();
        setIsOpen((prev) => {
          const nextState = !prev;
          if (nextState) {
            clampModalToScreen();
          }
          return nextState;
        });
      } else if (iconDragState.current.hasMoved) {
        // Save dragged icon position
        try {
          localStorage.setItem(
            "mauze_calc_icon_pos",
            JSON.stringify(iconPos)
          );
        } catch (_) {}
      }
    };

    window.addEventListener("pointermove", handleWindowPointerMove, {
      passive: false
    });
    window.addEventListener("pointerup", handleWindowPointerUp);
    window.addEventListener("pointercancel", handleWindowPointerUp);
  };

  // ----------------- BULLETPROOF POINTER EVENTS FOR MODAL DRAGGING -----------------
  const handleModalHeaderPointerDown = (e) => {
    // Only primary button
    if (e.button !== undefined && e.button !== 0) return;

    modalDragState.current = {
      isDragging: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: modalPos.x,
      originY: modalPos.y,
      hasMoved: false
    };

    const handleWindowModalMove = (moveEvent) => {
      if (!modalDragState.current.isDragging) return;
      const dx = moveEvent.clientX - modalDragState.current.startX;
      const dy = moveEvent.clientY - modalDragState.current.startY;

      if (
        !modalDragState.current.hasMoved &&
        (Math.abs(dx) > 4 || Math.abs(dy) > 4)
      ) {
        modalDragState.current.hasMoved = true;
      }

      if (modalDragState.current.hasMoved) {
        const maxX = Math.max(10, window.innerWidth - 330);
        const maxY = Math.max(10, window.innerHeight - 510);
        const newX = Math.max(
          10,
          Math.min(maxX, modalDragState.current.originX + dx)
        );
        const newY = Math.max(
          10,
          Math.min(maxY, modalDragState.current.originY + dy)
        );

        setModalPos({ x: newX, y: newY });
      }
    };

    const handleWindowModalUp = () => {
      if (!modalDragState.current.isDragging) return;
      modalDragState.current.isDragging = false;

      window.removeEventListener("pointermove", handleWindowModalMove);
      window.removeEventListener("pointerup", handleWindowModalUp);
      window.removeEventListener("pointercancel", handleWindowModalUp);

      if (modalDragState.current.hasMoved) {
        try {
          localStorage.setItem(
            "mauze_calc_modal_pos",
            JSON.stringify(modalPos)
          );
        } catch (_) {}
      }
    };

    window.addEventListener("pointermove", handleWindowModalMove, {
      passive: false
    });
    window.addEventListener("pointerup", handleWindowModalUp);
    window.addEventListener("pointercancel", handleWindowModalUp);
  };

  // ----------------- CALCULATOR ENGINE -----------------
  const handleDigit = (digit) => {
    triggerHaptic();
    if (isResultState) {
      setDisplay(String(digit));
      setFormula("");
      setIsResultState(false);
      return;
    }
    setDisplay((prev) => {
      if (prev === "0" || prev === "Error" || prev === "Cannot divide by 0") {
        return String(digit);
      }
      if (prev.length >= 14) return prev; // Limit max digits
      return prev + digit;
    });
  };

  const handleDecimal = () => {
    triggerHaptic();
    if (isResultState) {
      setDisplay("0.");
      setFormula("");
      setIsResultState(false);
      return;
    }
    if (display.includes(".")) return;
    setDisplay((prev) => prev + ".");
  };

  const handleOperator = (op) => {
    triggerHaptic();
    setIsResultState(false);
    if (display === "Error" || display === "Cannot divide by 0") return;

    if (formula && !display) {
      setFormula(formula.slice(0, -1) + ` ${op} `);
      return;
    }

    setFormula((prev) => `${prev ? prev + " " : ""}${display} ${op}`);
    setDisplay("0");
  };

  const handleEquals = () => {
    triggerHaptic();
    if (!formula && !isResultState) return;
    try {
      const fullExpr = `${formula} ${display}`.trim();
      const res = safeEvaluate(fullExpr);
      setDisplay(String(res));
      setFormula(`${fullExpr} =`);
      setIsResultState(true);
    } catch (err) {
      setDisplay("Error");
      setFormula("");
      setIsResultState(true);
    }
  };

  const handleBackspace = () => {
    triggerHaptic();
    if (isResultState) {
      handleClearAll();
      return;
    }
    setDisplay((prev) => {
      if (prev.length <= 1 || prev === "Error") return "0";
      return prev.slice(0, -1);
    });
  };

  const handleClearAll = () => {
    triggerHaptic();
    setDisplay("0");
    setFormula("");
    setIsResultState(false);
  };

  const handleClearEntry = () => {
    triggerHaptic();
    setDisplay("0");
  };

  const handlePlusMinus = () => {
    triggerHaptic();
    if (display === "0" || display === "Error") return;
    setDisplay((prev) => (prev.startsWith("-") ? prev.slice(1) : "-" + prev));
  };

  const handlePercent = () => {
    triggerHaptic();
    try {
      const val = parseFloat(display);
      if (!isNaN(val)) {
        setDisplay(String(val / 100));
      }
    } catch (_) {}
  };

  // Quick preset adjusters (+0.5, +1, -0.5, -1)
  const handleQuickAdjust = (amount) => {
    triggerHaptic();
    try {
      const current = parseFloat(display) || 0;
      const next = Math.max(0, Math.round((current + amount) * 10) / 10);
      setDisplay(String(next));
      setIsResultState(false);
    } catch (_) {}
  };

  // Preset max benchmark scores (30, 20, 100)
  const handleSetBenchmark = (val) => {
    triggerHaptic();
    setDisplay(String(val));
    setIsResultState(false);
  };

  // Copy result to clipboard
  const handleCopyResult = async () => {
    triggerHaptic();
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(display);
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      }
    } catch (_) {}
  };

  if (typeof document === "undefined") return null;

  // Render via React Portal directly into document.body to avoid parent transforms, overflows, or clipping
  return createPortal(
    <>
      {/* ── DOCKED RESTORE BUTTON (When User Chose to Hide the Icon) ── */}
      {isHidden && (
        <button
          type="button"
          className="calc-docked-pill atfal-no-flip"
          onClick={() => {
            triggerHaptic();
            setIsHidden(false);
            setIsOpen(true);
            clampModalToScreen();
          }}
          title="Show Tahfeez Calculator"
        >
          <Calculator size={14} />
          <span>Tahfeez Calc</span>
        </button>
      )}

      {/* ── 1. MOVEABLE FLOATING TRIGGER BADGE ── */}
      {!isHidden && (
        <div
          className={`calc-floating-trigger atfal-no-flip ${isOpen ? "active" : ""}`}
          style={{
            left: `${iconPos.x}px`,
            top: `${iconPos.y}px`
          }}
          onPointerDown={handleIconPointerDown}
          title="Tahfeez Score Calculator (Click to open, drag anywhere)"
        >
          <div className="calc-floating-inner">
            <Calculator size={22} className="calc-pulse-icon" />
            <span className="calc-floating-label">Calc</span>
          </div>
        </div>
      )}

      {/* ── 2. MOVEABLE FULL FEATURE CALCULATOR WINDOW ── */}
      {isOpen && (
        <div
          className="calc-window-card card-appear atfal-no-flip"
          style={{
            left: `${modalPos.x}px`,
            top: `${modalPos.y}px`
          }}
        >
          {/* Draggable Header */}
          <div
            className="calc-window-header"
            onPointerDown={handleModalHeaderPointerDown}
            title="Drag anywhere on this header to move calculator"
          >
            <div className="calc-header-title">
              <span className="calc-header-icon-wrap">
                <Calculator size={15} />
              </span>
              <div className="calc-header-text">
                <strong>Tahfeez Calculator</strong>
                <span className="calc-drag-hint">Move anywhere • Draggable</span>
              </div>
            </div>

            <div
              className="calc-header-actions"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="calc-header-btn"
                onClick={() => {
                  triggerHaptic();
                  setIsOpen(false);
                }}
                title="Minimize calculator"
              >
                <Minus size={14} />
              </button>
              <button
                type="button"
                className="calc-header-btn close"
                onClick={() => {
                  triggerHaptic();
                  setIsHidden(true);
                  setIsOpen(false);
                }}
                title="Hide calculator icon"
              >
                <EyeOff size={13} />
              </button>
            </div>
          </div>

          {/* Quick Score Adjustment Presets Bar */}
          <div className="calc-preset-bar">
            <span className="calc-preset-label">Score Presets:</span>
            <div className="calc-preset-buttons">
              <button
                type="button"
                onClick={() => handleQuickAdjust(0.5)}
                title="Add 0.5"
              >
                +0.5
              </button>
              <button
                type="button"
                onClick={() => handleQuickAdjust(1)}
                title="Add 1"
              >
                +1
              </button>
              <button
                type="button"
                onClick={() => handleQuickAdjust(-0.5)}
                title="Subtract 0.5"
              >
                −0.5
              </button>
              <button
                type="button"
                onClick={() => handleQuickAdjust(-1)}
                title="Subtract 1"
              >
                −1
              </button>
              <span className="calc-preset-divider" />
              <button
                type="button"
                className="gold"
                onClick={() => handleSetBenchmark(30)}
                title="Max 30 (Murajah/Juz Hali)"
              >
                30
              </button>
              <button
                type="button"
                className="gold"
                onClick={() => handleSetBenchmark(20)}
                title="Max 20 (Takhteet/Jadeed)"
              >
                20
              </button>
              <button
                type="button"
                className="gold"
                onClick={() => handleSetBenchmark(100)}
                title="Max 100 (Total)"
              >
                100
              </button>
            </div>
          </div>

          {/* Digital LED Display Screen */}
          <div className="calc-display-zone">
            <div className="calc-formula-tape">{formula || " "}</div>
            <div className="calc-primary-row">
              <span
                className={`calc-primary-display ${
                  display.length > 9 ? "small" : ""
                }`}
              >
                {display}
              </span>
              <button
                type="button"
                className={`calc-copy-btn ${copied ? "copied" : ""}`}
                onClick={handleCopyResult}
                title="Copy score to clipboard"
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            </div>
          </div>

          {/* Keypad Grid */}
          <div className="calc-keypad-grid">
            {/* Row 1 */}
            <button
              type="button"
              className="calc-key special clear"
              onClick={handleClearAll}
              title="All Clear"
            >
              AC
            </button>
            <button
              type="button"
              className="calc-key special"
              onClick={handleClearEntry}
              title="Clear Entry"
            >
              C
            </button>
            <button
              type="button"
              className="calc-key special"
              onClick={handlePercent}
              title="Percent"
            >
              %
            </button>
            <button
              type="button"
              className="calc-key special backspace"
              onClick={handleBackspace}
              title="Backspace"
            >
              <Delete size={16} />
            </button>
            <button
              type="button"
              className="calc-key operator"
              onClick={() => handleOperator("÷")}
              title="Divide"
            >
              ÷
            </button>

            {/* Row 2 */}
            <button
              type="button"
              className="calc-key number"
              onClick={() => handleDigit("7")}
            >
              7
            </button>
            <button
              type="button"
              className="calc-key number"
              onClick={() => handleDigit("8")}
            >
              8
            </button>
            <button
              type="button"
              className="calc-key number"
              onClick={() => handleDigit("9")}
            >
              9
            </button>
            <button
              type="button"
              className="calc-key operator"
              onClick={() => handleOperator("×")}
              title="Multiply"
            >
              ×
            </button>
            <button
              type="button"
              className="calc-key special"
              onClick={handlePlusMinus}
              title="Toggle Positive/Negative"
            >
              ±
            </button>

            {/* Row 3 */}
            <button
              type="button"
              className="calc-key number"
              onClick={() => handleDigit("4")}
            >
              4
            </button>
            <button
              type="button"
              className="calc-key number"
              onClick={() => handleDigit("5")}
            >
              5
            </button>
            <button
              type="button"
              className="calc-key number"
              onClick={() => handleDigit("6")}
            >
              6
            </button>
            <button
              type="button"
              className="calc-key operator"
              onClick={() => handleOperator("−")}
              title="Subtract"
            >
              −
            </button>
            <button
              type="button"
              className="calc-key util"
              onClick={() => handleOperator("(")}
              title="Open Parenthesis"
            >
              (
            </button>

            {/* Row 4 */}
            <button
              type="button"
              className="calc-key number"
              onClick={() => handleDigit("1")}
            >
              1
            </button>
            <button
              type="button"
              className="calc-key number"
              onClick={() => handleDigit("2")}
            >
              2
            </button>
            <button
              type="button"
              className="calc-key number"
              onClick={() => handleDigit("3")}
            >
              3
            </button>
            <button
              type="button"
              className="calc-key operator"
              onClick={() => handleOperator("+")}
              title="Add"
            >
              +
            </button>
            <button
              type="button"
              className="calc-key util"
              onClick={() => handleOperator(")")}
              title="Close Parenthesis"
            >
              )
            </button>

            {/* Row 5 */}
            <button
              type="button"
              className="calc-key number zero"
              onClick={() => handleDigit("0")}
            >
              0
            </button>
            <button
              type="button"
              className="calc-key number"
              onClick={handleDecimal}
            >
              .
            </button>
            <button
              type="button"
              className="calc-key equals"
              onClick={handleEquals}
              title="Calculate"
            >
              =
            </button>
          </div>
        </div>
      )}
    </>,
    document.body
  );
}
