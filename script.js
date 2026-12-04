"use strict";

  const $ = id => document.getElementById(id);

  const expressionEl = $("expression");
  const resultEl = $("result");
  const messageEl = $("message");
  const historyList = $("historyList");
  const historyPanel = $("historyPanel");

  const HISTORY_KEY = "nova-calculator-history-v1";
  const THEME_KEY = "nova-calculator-theme-v1";

  let expression = "";
  let answer = 0;
  let justEvaluated = false;
  let memory = 0;
  let angleMode = "DEG";
  let toastTimer;

  // Tokenizer and safe expression parser (no eval or Function).
  function tokenize(source) {
    const tokens = [];
    let i = 0;

    while (i < source.length) {
      const rest = source.slice(i);
      const ws = rest.match(/^\s+/);

      if (ws) {
        i += ws[0].length;
        continue;
      }

      const number = rest.match(/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);

      if (number) {
        tokens.push({ type: "number", value: Number(number[0]) });
        i += number[0].length;
        continue;
      }

      const ident = rest.match(/^[a-zA-Z]+/);

      if (ident) {
        tokens.push({ type: "ident", value: ident[0].toLowerCase() });
        i += ident[0].length;
        continue;
      }

      const ch = source[i];

      if ("+-−*/×÷^!()%".includes(ch)) {
        tokens.push({ type: "op", value: ch });
        i++;
        continue;
      }

      throw new Error("Invalid character in expression.");
    }

    return tokens;
  }

  function parse(source) {
    const tokens = tokenize(source);
    let pos = 0;

    const peek = () => tokens[pos];
    const take = () => tokens[pos++];

    const match = value =>
      peek()?.value === value && (take(), true);

    const expect = value => {
      if (!match(value)) {
        throw new Error("Please check your parentheses.");
      }
    };

    function factorial(n) {
      if (!Number.isInteger(n) || n < 0 || n > 170) {
        throw new Error(
          "Factorial needs a whole number from 0 to 170."
        );
      }

      let out = 1;

      for (let k = 2; k <= n; k++) {
        out *= k;
      }

      return out;
    }

    function primary() {
      if (match("+")) return primary();

      if (match("-") || match("−")) {
        return -primary();
      }

      if (match("(")) {
        const value = addSub();
        expect(")");
        return value;
      }

      const token = take();

      if (!token) {
        throw new Error("Enter a number to calculate.");
      }

      if (token.type === "number") {
        return token.value;
      }

      if (token.type === "ident") {
        if (token.value === "pi") return Math.PI;
        if (token.value === "e") return Math.E;

        if (
          ["sin", "cos", "tan", "sqrt", "log", "ln"]
            .includes(token.value)
        ) {
          expect("(");

          const x = addSub();

          expect(")");

          if (token.value === "sqrt") {
            if (x < 0) {
              throw new Error(
                "Square root needs a non-negative value."
              );
            }

            return Math.sqrt(x);
          }

          if (token.value === "log" || token.value === "ln") {
            if (x <= 0) {
              throw new Error(
                "Logarithms need a value greater than zero."
              );
            }

            return token.value === "log"
              ? Math.log10(x)
              : Math.log(x);
          }

          const radians =
            angleMode === "DEG"
              ? x * Math.PI / 180
              : x;

          if (
            token.value === "tan" &&
            Math.abs(Math.cos(radians)) < 1e-12
          ) {
            throw new Error(
              "Tangent is undefined at this angle."
            );
          }

          return Math[token.value](radians);
        }
      }

      throw new Error("Invalid expression.");
    }

    function postfix() {
      let value = primary();

      while (match("!")) {
        value = factorial(value);
      }

      return value;
    }

    function power() {
      let value = postfix();

      if (match("^")) {
        value = Math.pow(value, unary());
      }

      return value;
    }

    function unary() {
      return power();
    }

    function multiply() {
      let value = unary();

      while (
        peek() &&
        ["*", "×", "/", "÷", "%"].includes(peek().value)
      ) {
        const op = take().value;
        const rhs = unary();

        if (op === "*" || op === "×") {
          value *= rhs;
        } else if (op === "/" || op === "÷") {
          if (rhs === 0) {
            throw new Error("Cannot divide by zero.");
          }

          value /= rhs;
        } else {
          value %= rhs;
        }
      }

      return value;
    }

    function addSub() {
      let value = multiply();

      while (
        peek() &&
        ["+", "-", "−"].includes(peek().value)
      ) {
        const op = take().value;
        const rhs = multiply();

        value = op === "+"
          ? value + rhs
          : value - rhs;
      }

      return value;
    }

    const value = addSub();

    if (pos !== tokens.length) {
      throw new Error("Please check the expression.");
    }

    if (!Number.isFinite(value)) {
      throw new Error(
        "That operation is outside the supported number range."
      );
    }

    return value;
  }

  function format(n) {
    if (!Number.isFinite(n)) return "Error";

    if (Object.is(n, -0) || Math.abs(n) < 1e-12) {
      n = 0;
    }

    return Number(n.toPrecision(12)).toString();
  }

  function prettyExpression(value) {
    return value
      .replace(/\*/g, "×")
      .replace(/\//g, "÷")
      .replace(/-/g, "−");
  }

  function updateDisplay() {
    expressionEl.textContent =
      expression ? prettyExpression(expression) : "0";

    resultEl.textContent = format(answer);

    $("memoryIndicator").hidden = memory === 0;
  }

  function showMessage(text = "") {
    messageEl.textContent = text;
  }

  function showToast(text) {
    const toast = $("toast");

    toast.textContent = text;
    toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
      toast.classList.remove("show");
    }, 1900);
  }

  function setExpression(next) {
    expression = next;
    showMessage("");

    try {
      answer = expression.trim() ? parse(expression) : 0;
    } catch {
      answer = NaN;
    }

    resultEl.textContent = Number.isFinite(answer)
      ? format(answer)
      : "—";

    expressionEl.textContent =
      expression ? prettyExpression(expression) : "0";

    $("memoryIndicator").hidden = memory === 0;
  }

  function insert(value) {
    if (
      justEvaluated &&
      /[\d.πe(]/i.test(value)
    ) {
      expression = "";
    }

    justEvaluated = false;

    if (
      value === "." &&
      /(?:^|[+\-−×÷*/^(])(?:\d*\.\d*)$/.test(expression)
    ) {
      return;
    }

    setExpression(expression + value);
  }

  function clearAll() {
    expression = "";
    answer = 0;
    justEvaluated = false;

    showMessage("");
    updateDisplay();
  }

  function deleteLast() {
    if (justEvaluated) {
      clearAll();
      return;
    }

    setExpression(expression.slice(0, -1));
  }

  function toggleSign() {
    if (!expression) {
      setExpression("-");
      return;
    }

    const match = expression.match(/(\d*\.?\d+)(?!.*\d)/);

    if (match) {
      const start = match.index;
      const before = expression.slice(0, start);
      const value = match[0];

      setExpression(
        before.endsWith("-")
          ? before.slice(0, -1) + value
          : before + "-" + value
      );
    } else {
      setExpression("-(" + expression + ")");
    }
  }

  function percent() {
    if (!expression) return;

    try {
      const value = parse(expression) / 100;
      setExpression(format(value));
    } catch (err) {
      showMessage(err.message);
    }
  }

  function calculate() {
    if (!expression.trim()) return;

    try {
      const value = parse(expression);
      const result = format(value);

      addHistory(prettyExpression(expression), result);

      answer = value;
      expression = result;
      justEvaluated = true;

      showMessage("");

      expressionEl.textContent = prettyExpression(expression);
      resultEl.textContent = result;

      resultEl.classList.remove("pop");
      void resultEl.offsetWidth;
      resultEl.classList.add("pop");

    } catch (err) {
      showMessage(err.message);
    }
  }

  // History functions
  function readHistory() {
    try {
      const data = JSON.parse(
        localStorage.getItem(HISTORY_KEY) || "[]"
      );

      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  let history = readHistory();

  function saveHistory() {
    try {
      localStorage.setItem(
        HISTORY_KEY,
        JSON.stringify(history)
      );
    } catch {
      showToast("History storage is unavailable.");
    }
  }

  function addHistory(expr, res) {
    history.unshift({
      expr,
      res,
      id: Date.now() + Math.random()
    });

    history = history.slice(0, 30);

    saveHistory();
    renderHistory();
  }

  function renderHistory() {
    historyList.replaceChildren();

    if (!history.length) {
      const p = document.createElement("p");

      p.className = "empty-history";
      p.textContent = "Your calculations will appear here.";

      historyList.append(p);
      return;
    }

    history.forEach(item => {
      const row = document.createElement("button");

      row.type = "button";
      row.className = "history-entry";

      row.setAttribute(
        "aria-label",
        `Reuse ${item.expr} equals ${item.res}`
      );

      const exp = document.createElement("div");
      exp.className = "history-expression";
      exp.textContent = item.expr;

      const res = document.createElement("div");
      res.className = "history-answer";
      res.textContent = item.res;

      row.append(exp, res);

      row.addEventListener("click", () => {
        setExpression(item.res);
        justEvaluated = true;
        showMessage("");
      });

      historyList.append(row);
    });
  }

  // Memory functions
  function memoryAction(action) {
    const current = Number.isFinite(answer) ? answer : 0;

    if (action === "memory-clear") {
      memory = 0;
    }

    if (action === "memory-recall") {
      insert(format(memory));
    }

    if (action === "memory-add") {
      memory += current;
    }

    if (action === "memory-subtract") {
      memory -= current;
    }

    $("memoryIndicator").hidden = memory === 0;

    showToast(
      action === "memory-recall"
        ? "Memory recalled"
        : "Memory updated"
    );
  }

  // Calculator modes
  function setMode(scientific) {
    $("scientificKeys").hidden = !scientific;

    $("modeIndicator").classList.toggle(
      "scientific",
      scientific
    );

    $("standardMode").classList.toggle(
      "active",
      !scientific
    );

    $("scientificMode").classList.toggle(
      "active",
      scientific
    );

    $("standardMode").setAttribute(
      "aria-pressed",
      String(!scientific)
    );

    $("scientificMode").setAttribute(
      "aria-pressed",
      String(scientific)
    );

    $("modeLabel").textContent = scientific
      ? "SCIENTIFIC MODE"
      : "STANDARD MODE";
  }

  function setAngle(mode) {
    angleMode = mode;

    $("degreeMode").classList.toggle(
      "active",
      mode === "DEG"
    );

    $("radianMode").classList.toggle(
      "active",
      mode === "RAD"
    );

    $("degreeMode").setAttribute(
      "aria-pressed",
      String(mode === "DEG")
    );

    $("radianMode").setAttribute(
      "aria-pressed",
      String(mode === "RAD")
    );
  }

  // Dark and light themes
  function setTheme(theme) {
    document.body.classList.toggle(
      "light",
      theme === "light"
    );

    $("themeIcon").textContent =
      theme === "light" ? "☾" : "☼";

    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {}
  }

  // Standard keypad
  document.querySelector(".keypad").addEventListener(
    "click",
    event => {
      const btn = event.target.closest("button");

      if (!btn) return;

      const action = btn.dataset.action;
      const value = btn.dataset.insert;

      if (value !== undefined) {
        insert(value);
      } else if (action === "clear") {
        clearAll();
      } else if (action === "sign") {
        toggleSign();
      } else if (action === "percent") {
        percent();
      } else if (action === "equals") {
        calculate();
      }
    }
  );

  // Scientific keypad
  $("scientificKeys").addEventListener(
    "click",
    event => {
      const btn = event.target.closest("button");

      if (!btn) return;

      if (btn.dataset.insert !== undefined) {
        insert(btn.dataset.insert);
      }

      if (btn.dataset.action === "delete") {
        deleteLast();
      }

      if (btn.dataset.action === "clear") {
        clearAll();
      }
    }
  );

  // Memory buttons
  document.querySelector(".memory-row").addEventListener(
    "click",
    event => {
      const btn = event.target.closest("button");

      if (btn) {
        memoryAction(btn.dataset.action);
      }
    }
  );

  // Mode buttons
  $("standardMode").addEventListener(
    "click",
    () => setMode(false)
  );

  $("scientificMode").addEventListener(
    "click",
    () => setMode(true)
  );

  $("degreeMode").addEventListener(
    "click",
    () => setAngle("DEG")
  );

  $("radianMode").addEventListener(
    "click",
    () => setAngle("RAD")
  );

  // Theme button
  $("themeToggle").addEventListener("click", () => {
    setTheme(
      document.body.classList.contains("light")
        ? "dark"
        : "light"
    );
  });

  // History panel
  $("historyToggle").addEventListener("click", () => {
    historyPanel.classList.toggle("open");

    historyPanel.setAttribute(
      "aria-hidden",
      String(!historyPanel.classList.contains("open"))
    );
  });

  $("clearHistory").addEventListener("click", () => {
    history = [];

    saveHistory();
    renderHistory();
    showToast("History cleared");
  });

  // Copy result
  $("copyResult").addEventListener(
    "click",
    async () => {
      const text = Number.isFinite(answer)
        ? format(answer)
        : resultEl.textContent;

      if (text === "—" || text === "Error") {
        showToast("There is no result to copy");
        return;
      }

      try {
        await navigator.clipboard.writeText(text);
        showToast("Result copied");
      } catch {
        showToast(
          "Clipboard access is unavailable in this browser"
        );
      }
    }
  );

  // Keyboard support
  document.addEventListener("keydown", event => {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    if (/^\d$/.test(event.key)) {
      insert(event.key);
      return;
    }

    if (event.key === ".") {
      insert(".");
      return;
    }

    const operators = {
      "+": "+",
      "-": "-",
      "*": "*",
      "/": "/",
      "^": "^",
      "(": "(",
      ")": ")",
      "%": "%"
    };

    if (operators[event.key]) {
      event.preventDefault();
      insert(operators[event.key]);
      return;
    }

    if (event.key === "Enter" || event.key === "=") {
      event.preventDefault();
      calculate();
    } else if (event.key === "Backspace") {
      event.preventDefault();
      deleteLast();
    } else if (event.key === "Escape") {
      clearAll();
      showMessage("");
    }
  });

  // Initial setup
  try {
    setTheme(
      localStorage.getItem(THEME_KEY) || "dark"
    );
  } catch {
    setTheme("dark");
  }

  setMode(false);
  setAngle("DEG");
  renderHistory();
  updateDisplay();
;