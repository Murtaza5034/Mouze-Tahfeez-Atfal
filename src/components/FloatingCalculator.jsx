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
  EyeOff,
  Maximize2
} from "lucide-react";
import "./FloatingCalculator.css";

/**
 * Safe mathematical expression evaluator.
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

  const tokens = [];
  const regex = /\d+(\.\d+)?|[+\-*/%()]/g;
  let match;
  while ((match = regex.exec(sanitized)) !== null) {
    tokens.push(match[0]);
  }

  if (tokens.length === 0) return 0;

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

  return Math.round((stack[0] + Number.EPSILON) * 1e6) / 1e6;
}

export default function FloatingCalculator() {
  // Window open and hidden states
  const [isOpen, setIsOpen] = useState(false);
  const [isHidden, setIsHidden] = useState(false);
  const [copied, setCopied] = useState(false);

  // Calculation state
  const [display, setDisplay] = useState("0");
  const [formula, setFormula] = useState("");
  const [isResultState, setIsResultState] = useState(false);

  // Helper to compute exact center coordinates on any screen size
  const getCenterCoords = useCallback(() => {
    if (typeof window === "undefined") return { x: 30, y: 80 };
    const modalW = Math.min(326, window.innerWidth - 20);
    const modalH = Math.min(520, window.innerHeight - 30);
    const cx = Math.max(10, Math.round((window.innerWidth - modalW) / 2));
    const cy = Math.max(15, Math.round((window.innerHeight - modalH) / 2));
    return { x: cx, y: cy };
  }, []);

  // Modal position (starts centered by default)
  const [modalPos, setModalPos] = useState(() => getCenterCoords());

  // Floating trigger button position
  const [iconPos, setIconPos] = useState(() => {
    try {
      const saved = localStorage.getItem("mauze_calc_icon_pos");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.x === "number" && typeof parsed?.y === "number") {
          return parsed;
        }
      }
    } catch (_) {}
    return {
      x: typeof window !== "undefined" ? Math.max(16, window.innerWidth - 76) : 280,
      y: typeof window !== "undefined" ? Math.max(80, window.innerHeight - 180) : 460
    };
  });

  // Dragging detection refs
  const iconWasDraggedRef = useRef(false);
  const iconDragStartRef = useRef({ x: 0, y: 0, origX: 0, origY: 0, active: false });

  const modalDragRef = useRef({
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    isDragging: false
  });

  // Haptic feedback
  const triggerHaptic = () => {
    try {
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate(8);
      }
    } catch (_) {}
  };

  // Centering action
  const openAtCenter = useCallback(() => {
    setModalPos(getCenterCoords());
    setIsOpen(true);
  }, [getCenterCoords]);

  // Keep positions bounded inside screen on resize
  useEffect(() => {
    const handleResize = () => {
      setIconPos((prev) => ({
        x: Math.max(10, Math.min(window.innerWidth - 72, prev.x)),
        y: Math.max(10, Math.min(window.innerHeight - 72, prev.y))
      }));
      setModalPos((prev) => {
        const modalW = Math.min(326, window.innerWidth - 20);
        const modalH = Math.min(520, window.innerHeight - 30);
        return {
          x: Math.max(8, Math.min(window.innerWidth - modalW - 8, prev.x)),
          y: Math.max(8, Math.min(window.innerHeight - modalH - 8, prev.y))
        };
      });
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
        return;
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

  // ----------------- DRAG FOR FLOATING TRIGGER -----------------
  const handleTriggerPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    iconWasDraggedRef.current = false;
    iconDragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      origX: iconPos.x,
      origY: iconPos.y,
      active: true
    };

    const handlePointerMove = (moveEv) => {
      if (!iconDragStartRef.current.active) return;
      const dx = moveEv.clientX - iconDragStartRef.current.x;
      const dy = moveEv.clientY - iconDragStartRef.current.y;

      if (!iconWasDraggedRef.current && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
        iconWasDraggedRef.current = true;
      }

      if (iconWasDraggedRef.current) {
        const maxX = Math.max(10, window.innerWidth - 68);
        const maxY = Math.max(10, window.innerHeight - 68);
        setIconPos({
          x: Math.max(8, Math.min(maxX, iconDragStartRef.current.origX + dx)),
          y: Math.max(8, Math.min(maxY, iconDragStartRef.current.origY + dy))
        });
      }
    };

    const handlePointerUp = () => {
      iconDragStartRef.current.active = false;
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);

      if (iconWasDraggedRef.current) {
        try {
          localStorage.setItem("mauze_calc_icon_pos", JSON.stringify(iconPos));
        } catch (_) {}
      }
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: false });
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
  };

  // Pure click handler on floating button: 100% reliable, zero ghost click, zero synthetic race condition
  const handleTriggerClick = (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (iconWasDraggedRef.current) {
      iconWasDraggedRef.current = false;
      return;
    }

    triggerHaptic();
    if (isOpen) {
      setIsOpen(false);
    } else {
      openAtCenter();
    }
  };

  // ----------------- DRAG FOR MODAL WINDOW (HEADER) -----------------
  const handleModalHeaderPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target.closest("button")) return; // Don't drag if clicking buttons

    modalDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: modalPos.x,
      origY: modalPos.y,
      isDragging: true
    };

    const handleWindowMove = (ev) => {
      if (!modalDragRef.current.isDragging) return;
      const dx = ev.clientX - modalDragRef.current.startX;
      const dy = ev.clientY - modalDragRef.current.startY;
      const modalW = Math.min(326, window.innerWidth - 20);
      const modalH = Math.min(520, window.innerHeight - 30);
      const maxX = Math.max(8, window.innerWidth - modalW - 8);
      const maxY = Math.max(8, window.innerHeight - modalH - 8);

      setModalPos({
        x: Math.max(8, Math.min(maxX, modalDragRef.current.origX + dx)),
        y: Math.max(8, Math.min(maxY, modalDragRef.current.origY + dy))
      });
    };

    const handleWindowUp = () => {
      modalDragRef.current.isDragging = false;
      window.removeEventListener("pointermove", handleWindowMove);
      window.removeEventListener("pointerup", handleWindowUp);
      window.removeEventListener("pointercancel", handleWindowUp);
    };

    window.addEventListener("pointermove", handleWindowMove, { passive: false });
    window.addEventListener("pointerup", handleWindowUp);
    window.addEventListener("pointercancel", handleWindowUp);
  };

  // ----------------- CALCULATOR KEY ENGINE -----------------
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
      if (prev.length >= 14) return prev;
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

  const handleQuickAdjust = (amount) => {
    triggerHaptic();
    try {
      const current = parseFloat(display) || 0;
      const next = Math.max(0, Math.round((current + amount) * 10) / 10);
      setDisplay(String(next));
      setIsResultState(false);
    } catch (_) {}
  };

  const handleSetBenchmark = (val) => {
    triggerHaptic();
    setDisplay(String(val));
    setIsResultState(false);
  };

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
            openAtCenter();
          }}
          title="Show Tahfeez Calculator"
        >
          <Calculator size={14} />
          <span>Tahfeez Calc</span>
        </button>
      )}

      {/* ── 1. MOVEABLE FLOATING TRIGGER BADGE ── */}
      {!isHidden && (
        <button
          type="button"
          className={`calc-floating-trigger atfal-no-flip ${isOpen ? "active" : ""}`}
          style={{
            left: `${iconPos.x}px`,
            top: `${iconPos.y}px`
          }}
          onPointerDown={handleTriggerPointerDown}
          onClick={handleTriggerClick}
          title="Tahfeez Score Calculator (Click to open, drag to move)"
        >
          <div className="calc-floating-inner">
            <Calculator size={22} className="calc-pulse-icon" />
            <span className="calc-floating-label">Calc</span>
          </div>
        </button>
      )}

      {/* ── 2. MOVEABLE FULL FEATURE CALCULATOR WINDOW ── */}
      {isOpen && (
        <div
          className="calc-window-card atfal-no-flip"
          style={{
            left: `${modalPos.x}px`,
            top: `${modalPos.y}px`
          }}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {/* Draggable Header */}
          <div
            className="calc-window-header"
            onPointerDown={handleModalHeaderPointerDown}
            title="Drag anywhere on header to move"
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

            <div className="calc-header-actions">
              {/* Center on Screen button */}
              <button
                type="button"
                className="calc-header-btn"
                onClick={() => {
                  triggerHaptic();
                  openAtCenter();
                }}
                title="Center calculator on screen"
              >
                <Maximize2 size={12} />
              </button>

              {/* Minimize button */}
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

              {/* Close button */}
              <button
                type="button"
                className="calc-header-btn close"
                onClick={() => {
                  triggerHaptic();
                  setIsOpen(false);
                }}
                title="Close calculator"
              >
                <X size={14} />
              </button>

              {/* Hide floating button */}
              <button
                type="button"
                className="calc-header-btn hide"
                onClick={() => {
                  triggerHaptic();
                  setIsHidden(true);
                  setIsOpen(false);
                }}
                title="Hide calculator icon"
              >
                <EyeOff size={12} />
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
