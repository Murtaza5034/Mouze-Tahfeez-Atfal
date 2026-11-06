import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Calculator,
  X,
  Minus,
  Copy,
  Check,
  RotateCcw,
  Delete,
  GripHorizontal,
  Maximize2,
  Sparkles,
  Eye,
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

export default function FloatingCalculator({ externalVisible, onToggleExternal }) {
  // Window and visibility states
  const [isOpen, setIsOpen] = useState(false);
  const [isHidden, setIsHidden] = useState(false);
  const [copied, setCopied] = useState(false);

  // Calculation state
  const [display, setDisplay] = useState("0");
  const [formula, setFormula] = useState("");
  const [isResultState, setIsResultState] = useState(false);

  // Draggable position states
  const [iconPos, setIconPos] = useState(() => {
    try {
      const saved = localStorage.getItem("mauze_calc_icon_pos");
      if (saved) return JSON.parse(saved);
    } catch (_) {}
    return {
      x: typeof window !== "undefined" ? Math.max(20, window.innerWidth - 82) : 260,
      y: typeof window !== "undefined" ? Math.max(60, window.innerHeight - 170) : 480
    };
  });

  const [modalPos, setModalPos] = useState(() => {
    try {
      const saved = localStorage.getItem("mauze_calc_modal_pos");
      if (saved) return JSON.parse(saved);
    } catch (_) {}
    return {
      x: typeof window !== "undefined" ? Math.max(16, (window.innerWidth - 330) / 2) : 30,
      y: typeof window !== "undefined" ? Math.max(40, (window.innerHeight - 490) / 2) : 80
    };
  });

  // Dragging refs
  const iconRef = useRef(null);
  const modalRef = useRef(null);
  const isDraggingIcon = useRef(false);
  const isDraggingModal = useRef(false);
  const dragStart = useRef({ mouseX: 0, mouseY: 0, posX: 0, posY: 0, hasMoved: false });

  // Keep positions bounded inside screen on resize
  useEffect(() => {
    const handleResize = () => {
      setIconPos((prev) => ({
        x: Math.max(10, Math.min(window.innerWidth - 75, prev.x)),
        y: Math.max(10, Math.min(window.innerHeight - 75, prev.y))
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
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.isContentEditable) {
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

  // Haptic feedback for touch devices
  const triggerHaptic = () => {
    try {
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate(8);
      }
    } catch (_) {}
  };

  // ----------------- DRAG LOGIC FOR FLOATING ICON -----------------
  const handleIconPointerDown = (e) => {
    if (e.button && e.button !== 0) return;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;

    isDraggingIcon.current = true;
    dragStart.current = {
      mouseX: clientX,
      mouseY: clientY,
      posX: iconPos.x,
      posY: iconPos.y,
      hasMoved: false
    };

    const handlePointerMove = (moveEvent) => {
      if (!isDraggingIcon.current) return;
      const currentX = moveEvent.touches ? moveEvent.touches[0].clientX : moveEvent.clientX;
      const currentY = moveEvent.touches ? moveEvent.touches[0].clientY : moveEvent.clientY;
      const dx = currentX - dragStart.current.mouseX;
      const dy = currentY - dragStart.current.mouseY;

      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        dragStart.current.hasMoved = true;
      }

      const newX = Math.max(8, Math.min(window.innerWidth - 68, dragStart.current.posX + dx));
      const newY = Math.max(8, Math.min(window.innerHeight - 68, dragStart.current.posY + dy));

      setIconPos({ x: newX, y: newY });
    };

    const handlePointerUp = () => {
      isDraggingIcon.current = false;
      window.removeEventListener("mousemove", handlePointerMove);
      window.removeEventListener("mouseup", handlePointerUp);
      window.removeEventListener("touchmove", handlePointerMove);
      window.removeEventListener("touchend", handlePointerUp);

      try {
        localStorage.setItem("mauze_calc_icon_pos", JSON.stringify(iconPos));
      } catch (_) {}

      // If it wasn't a drag move, treat as a toggle click
      if (!dragStart.current.hasMoved) {
        triggerHaptic();
        setIsOpen((prev) => !prev);
      }
    };

    window.addEventListener("mousemove", handlePointerMove);
    window.addEventListener("mouseup", handlePointerUp);
    window.addEventListener("touchmove", handlePointerMove, { passive: false });
    window.addEventListener("touchend", handlePointerUp);
  };

  // ----------------- DRAG LOGIC FOR MODAL WINDOW -----------------
  const handleModalHeaderPointerDown = (e) => {
    if (e.button && e.button !== 0) return;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;

    isDraggingModal.current = true;
    dragStart.current = {
      mouseX: clientX,
      mouseY: clientY,
      posX: modalPos.x,
      posY: modalPos.y,
      hasMoved: false
    };

    const handleModalPointerMove = (moveEvent) => {
      if (!isDraggingModal.current) return;
      const currentX = moveEvent.touches ? moveEvent.touches[0].clientX : moveEvent.clientX;
      const currentY = moveEvent.touches ? moveEvent.touches[0].clientY : moveEvent.clientY;
      const dx = currentX - dragStart.current.mouseX;
      const dy = currentY - dragStart.current.mouseY;

      const newX = Math.max(8, Math.min(window.innerWidth - 330, dragStart.current.posX + dx));
      const newY = Math.max(8, Math.min(window.innerHeight - 510, dragStart.current.posY + dy));

      setModalPos({ x: newX, y: newY });
    };

    const handleModalPointerUp = () => {
      isDraggingModal.current = false;
      window.removeEventListener("mousemove", handleModalPointerMove);
      window.removeEventListener("mouseup", handleModalPointerUp);
      window.removeEventListener("touchmove", handleModalPointerMove);
      window.removeEventListener("touchend", handleModalPointerUp);

      try {
        localStorage.setItem("mauze_calc_modal_pos", JSON.stringify(modalPos));
      } catch (_) {}
    };

    window.addEventListener("mousemove", handleModalPointerMove);
    window.addEventListener("mouseup", handleModalPointerUp);
    window.addEventListener("touchmove", handleModalPointerMove, { passive: false });
    window.addEventListener("touchend", handleModalPointerUp);
  };

  // ----------------- CALCULATOR KEY HANDLERS -----------------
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
      // Replace last operator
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

  // If user hid the floating calculator, show a subtle docked trigger tab
  if (isHidden) {
    return (
      <button
        type="button"
        className="calc-docked-pill atfal-no-flip"
        onClick={() => {
          triggerHaptic();
          setIsHidden(false);
          setIsOpen(true);
        }}
        title="Show Tahfeez Calculator"
      >
        <Calculator size={14} />
        <span>Calculator</span>
      </button>
    );
  }

  return (
    <>
      {/* ── 1. MOVEABLE FLOATING TRIGGER BUTTON ── */}
      <div
        ref={iconRef}
        className={`calc-floating-trigger atfal-no-flip ${isOpen ? "active" : ""}`}
        style={{
          left: `${iconPos.x}px`,
          top: `${iconPos.y}px`,
        }}
        onMouseDown={handleIconPointerDown}
        onTouchStart={handleIconPointerDown}
        title="Tahfeez Score Calculator (Drag anywhere on screen)"
      >
        <div className="calc-floating-inner">
          <Calculator size={22} className="calc-pulse-icon" />
          <span className="calc-floating-label">Calc</span>
        </div>

        {/* Small quick-hide X button on hover/tap */}
        <button
          type="button"
          className="calc-quick-hide-btn"
          onClick={(e) => {
            e.stopPropagation();
            triggerHaptic();
            setIsHidden(true);
            setIsOpen(false);
          }}
          title="Hide calculator button"
        >
          <X size={10} />
        </button>
      </div>

      {/* ── 2. MOVEABLE CALCULATOR WINDOW ── */}
      {isOpen && (
        <div
          ref={modalRef}
          className="calc-window-card card-appear atfal-no-flip"
          style={{
            left: `${modalPos.x}px`,
            top: `${modalPos.y}px`,
          }}
        >
          {/* Draggable Header */}
          <div
            className="calc-window-header"
            onMouseDown={handleModalHeaderPointerDown}
            onTouchStart={handleModalHeaderPointerDown}
          >
            <div className="calc-header-title">
              <span className="calc-header-icon-wrap">
                <Calculator size={15} />
              </span>
              <div className="calc-header-text">
                <strong>Tahfeez Calculator</strong>
                <span className="calc-drag-hint">Drag anywhere</span>
              </div>
            </div>

            <div className="calc-header-actions" onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="calc-header-btn"
                onClick={() => setIsOpen(false)}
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
                <X size={14} />
              </button>
            </div>
          </div>

          {/* Quick Score Adjustment Presets Bar */}
          <div className="calc-preset-bar">
            <span className="calc-preset-label">Score Presets:</span>
            <div className="calc-preset-buttons">
              <button type="button" onClick={() => handleQuickAdjust(0.5)} title="Add 0.5">
                +0.5
              </button>
              <button type="button" onClick={() => handleQuickAdjust(1)} title="Add 1">
                +1
              </button>
              <button type="button" onClick={() => handleQuickAdjust(-0.5)} title="Subtract 0.5">
                −0.5
              </button>
              <button type="button" onClick={() => handleQuickAdjust(-1)} title="Subtract 1">
                −1
              </button>
              <span className="calc-preset-divider" />
              <button type="button" className="gold" onClick={() => handleSetBenchmark(30)} title="Max 30 (Murajah/Juz Hali)">
                30
              </button>
              <button type="button" className="gold" onClick={() => handleSetBenchmark(20)} title="Max 20 (Takhteet/Jadeed)">
                20
              </button>
              <button type="button" className="gold" onClick={() => handleSetBenchmark(100)} title="Max 100 (Total)">
                100
              </button>
            </div>
          </div>

          {/* Digital LED Display Screen */}
          <div className="calc-display-zone">
            <div className="calc-formula-tape">{formula || " "}</div>
            <div className="calc-primary-row">
              <span className={`calc-primary-display ${display.length > 9 ? "small" : ""}`}>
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
            <button type="button" className="calc-key special clear" onClick={handleClearAll} title="All Clear">
              AC
            </button>
            <button type="button" className="calc-key special" onClick={handleClearEntry} title="Clear Entry">
              C
            </button>
            <button type="button" className="calc-key special" onClick={handlePercent} title="Percent">
              %
            </button>
            <button type="button" className="calc-key special backspace" onClick={handleBackspace} title="Backspace">
              <Delete size={16} />
            </button>
            <button type="button" className="calc-key operator" onClick={() => handleOperator("÷")} title="Divide">
              ÷
            </button>

            {/* Row 2 */}
            <button type="button" className="calc-key number" onClick={() => handleDigit("7")}>
              7
            </button>
            <button type="button" className="calc-key number" onClick={() => handleDigit("8")}>
              8
            </button>
            <button type="button" className="calc-key number" onClick={() => handleDigit("9")}>
              9
            </button>
            <button type="button" className="calc-key operator" onClick={() => handleOperator("×")} title="Multiply">
              ×
            </button>
            <button type="button" className="calc-key special" onClick={handlePlusMinus} title="Toggle Positive/Negative">
              ±
            </button>

            {/* Row 3 */}
            <button type="button" className="calc-key number" onClick={() => handleDigit("4")}>
              4
            </button>
            <button type="button" className="calc-key number" onClick={() => handleDigit("5")}>
              5
            </button>
            <button type="button" className="calc-key number" onClick={() => handleDigit("6")}>
              6
            </button>
            <button type="button" className="calc-key operator" onClick={() => handleOperator("−")} title="Subtract">
              −
            </button>
            <button type="button" className="calc-key util" onClick={() => handleOperator("(")} title="Open Parenthesis">
              (
            </button>

            {/* Row 4 */}
            <button type="button" className="calc-key number" onClick={() => handleDigit("1")}>
              1
            </button>
            <button type="button" className="calc-key number" onClick={() => handleDigit("2")}>
              2
            </button>
            <button type="button" className="calc-key number" onClick={() => handleDigit("3")}>
              3
            </button>
            <button type="button" className="calc-key operator" onClick={() => handleOperator("+")} title="Add">
              +
            </button>
            <button type="button" className="calc-key util" onClick={() => handleOperator(")")} title="Close Parenthesis">
              )
            </button>

            {/* Row 5 */}
            <button type="button" className="calc-key number zero" onClick={() => handleDigit("0")}>
              0
            </button>
            <button type="button" className="calc-key number" onClick={handleDecimal}>
              .
            </button>
            <button type="button" className="calc-key equals" onClick={handleEquals} title="Calculate">
              =
            </button>
          </div>
        </div>
      )}
    </>
  );
}
