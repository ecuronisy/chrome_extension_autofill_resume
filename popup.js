document.getElementById("fixBtn").addEventListener("click", async () => {
  const statusEl = document.getElementById("status");
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab?.id) {
    statusEl.textContent = "No se encontró la pestaña activa.";
    return;
  }

  statusEl.textContent = "Aplicando cambios...";

  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: fixWorkdayFields
    });
    statusEl.textContent = result || "Proceso finalizado.";
  } catch (err) {
    statusEl.textContent = `Error al ejecutar: ${err.message}`;
  }
});

async function fixWorkdayFields() {
  const PROFILE = {
    firstName: "Eduardo",
    lastName: "Curonisy Arevalo"
  };

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function setNativeValue(input, value) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
    if (setter) {
      setter.call(input, value);
    } else {
      input.value = value;
    }
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    input.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  function normalizePhone(raw) {
    let digits = (raw || "").replace(/\D/g, "");
    if (digits.length === 11 && digits.startsWith("1")) {
      digits = digits.slice(1);
    }
    return digits;
  }

  function looksLikeBadName(val, expected) {
    const clean = (val || "").trim();
    if (!clean) return true;
    if (clean === expected) return false;
    return /\b(miami|florida|fl|usa|united states|workday|resume|cv)\b/i.test(clean);
  }

  function findInputByLabelText(patterns) {
    const labels = Array.from(document.querySelectorAll("label"));
    for (const label of labels) {
      const text = (label.textContent || "").trim();
      if (!patterns.some(rx => rx.test(text))) continue;

      if (label.htmlFor) {
        const el = document.getElementById(label.htmlFor);
        if (el && el.tagName === "INPUT") return el;
      }

      const inside = label.querySelector("input");
      if (inside) return inside;

      let parent = label.parentElement;
      for (let i = 0; i < 4 && parent; i++) {
        const input = parent.querySelector("input");
        if (input) return input;
        parent = parent.parentElement;
      }
    }
    return null;
  }

  function splitValue(raw) {
    const clean = (raw || "").trim();
    if (!clean.includes("|")) return null;

    const parts = clean.split("|").map(s => s.trim()).filter(Boolean);
    if (parts.length < 2) return null;

    const left = parts[0];
    const right = parts.slice(1).join(" | ");

    const roleHints = /\b(engineer|developer|consultant|consultor|analyst|architect|manager|lead|senior|sr|specialist|director)\b/i;
    if (roleHints.test(left) && !roleHints.test(right)) {
      return { company: right, title: left };
    }
    return { company: left, title: right };
  }

  function findNearbyCompanyInput(titleInput) {
    let container = titleInput.parentElement;
    for (let i = 0; i < 8 && container; i++) {
      const found = container.querySelector(
        'input[data-automation-id*="company"], input[id*="company"]'
      );
      if (found) return found;
      container = container.parentElement;
    }
    return null;
  }

  function findNearbyTitleInput(companyInput) {
    let container = companyInput.parentElement;
    for (let i = 0; i < 8 && container; i++) {
      const found = container.querySelector(
        'input[data-automation-id*="jobTitle"], input[id*="jobTitle"]'
      );
      if (found) return found;
      container = container.parentElement;
    }
    return null;
  }

  async function selectWorkdayDropdown(btn, preferredRegexes) {
    btn.scrollIntoView({ block: "center" });
    btn.click();
    await sleep(250);

    const options = Array.from(
      document.querySelectorAll('[role="listbox"] [role="option"], [data-automation-id="promptOption"]')
    );

    if (!options.length) {
      document.body.click();
      return false;
    }

    for (const rx of preferredRegexes) {
      const match = options.find(opt => rx.test((opt.textContent || "").trim()));
      if (match) {
        match.click();
        await sleep(150);
        return true;
      }
    }

    // Si no encontró ninguna opción deseada, cierra el menú
    btn.click();
    await sleep(100);
    return false;
  }

  let fixedExperiences = 0;
  let fixedIdentity = 0;
  let fixedPhones = 0;
  let fixedLanguages = 0;

  // 1. Nombre y Apellido (solo si están vacíos o traen ruido como "Miami" / "Florida")
  const firstNameInputs = Array.from(
    document.querySelectorAll('input[data-automation-id*="firstName"], input[id*="firstName"], input[name*="firstName"]')
  );
  if (!firstNameInputs.length) {
    const lbl = findInputByLabelText([/^first name/i]);
    if (lbl) firstNameInputs.push(lbl);
  }
  for (const input of firstNameInputs) {
    if (looksLikeBadName(input.value, PROFILE.firstName)) {
      setNativeValue(input, PROFILE.firstName);
      fixedIdentity++;
    }
  }

  const lastNameInputs = Array.from(
    document.querySelectorAll('input[data-automation-id*="lastName"], input[id*="lastName"], input[name*="lastName"]')
  );
  if (!lastNameInputs.length) {
    const lbl = findInputByLabelText([/^last name/i]);
    if (lbl) lastNameInputs.push(lbl);
  }
  for (const input of lastNameInputs) {
    if (looksLikeBadName(input.value, PROFILE.lastName)) {
      setNativeValue(input, PROFILE.lastName);
      fixedIdentity++;
    }
  }

  // 2. Teléfono (sin +, sin 1 inicial de 11 dígitos, sin guiones ni espacios; excluye extensión)
  const phoneInputs = Array.from(
    document.querySelectorAll('input[type="tel"], input[data-automation-id*="phone"], input[id*="phone"], input[name*="phone"]')
  ).filter(el => !/extension|ext/i.test(`${el.id} ${el.name} ${el.dataset.automationId || ""}`));
  if (!phoneInputs.length) {
    const lbl = findInputByLabelText([/^phone number/i]);
    if (lbl) phoneInputs.push(lbl);
  }
  for (const input of phoneInputs) {
    const cleaned = normalizePhone(input.value);
    if (cleaned && cleaned !== input.value) {
      setNativeValue(input, cleaned);
      fixedPhones++;
    }
  }

  // 3. Experiencia laboral: caso habitual (Job Title con "|")
  const titleInputs = Array.from(
    document.querySelectorAll('input[data-automation-id*="jobTitle"], input[id*="jobTitle"]')
  );
  const companyInputs = Array.from(
    document.querySelectorAll('input[data-automation-id*="company"], input[id*="company"]')
  );
  const processedPairs = new Set();

  for (const titleInput of titleInputs) {
    const parsed = splitValue(titleInput.value);
    if (!parsed) continue;

    const companyInput = findNearbyCompanyInput(titleInput);
    if (!companyInput) continue;

    const pairKey = `${companyInput.id || companyInput.name || companyInputs.indexOf(companyInput)}|${titleInput.id || titleInput.name || titleInputs.indexOf(titleInput)}`;
    processedPairs.add(pairKey);

    if (!companyInput.value.trim() || companyInput.value.includes("|")) {
      setNativeValue(companyInput, parsed.company);
    }
    setNativeValue(titleInput, parsed.title);
    fixedExperiences++;
  }

  // 4. Experiencia laboral: caso inverso (Company con "|")
  for (const companyInput of companyInputs) {
    const parsed = splitValue(companyInput.value);
    if (!parsed) continue;

    const titleInput = findNearbyTitleInput(companyInput);
    if (!titleInput) continue;

    const pairKey = `${companyInput.id || companyInput.name || companyInputs.indexOf(companyInput)}|${titleInput.id || titleInput.name || titleInputs.indexOf(titleInput)}`;
    if (processedPairs.has(pairKey)) continue;

    if (!titleInput.value.trim() || titleInput.value.includes("|")) {
      setNativeValue(companyInput, parsed.company);
      setNativeValue(titleInput, parsed.title);
      fixedExperiences++;
    }
  }

  // 5. Idiomas: marcar "I am fluent in this language." y seleccionar Fluent / Advanced
  const labels = Array.from(document.querySelectorAll("label"));

  // 5a. Checkbox "I am fluent in this language."
  for (const label of labels) {
    if (!/i am fluent in this language/i.test(label.textContent || "")) continue;
    let checkbox = label.htmlFor ? document.getElementById(label.htmlFor) : null;
    if (!checkbox) checkbox = label.querySelector('input[type="checkbox"]');
    if (!checkbox && label.parentElement) {
      checkbox = label.parentElement.querySelector('input[type="checkbox"]');
    }
    if (checkbox && !checkbox.checked) {
      checkbox.click();
      fixedLanguages++;
      await sleep(100);
    }
  }

  // 5b. Desplegables: Comprehension, Overall, Reading, Speaking, Writing
  const proficiencyLabels = /^(comprehension|overall|reading|speaking|writing)\s*\*?$/i;
  for (const label of labels) {
    const text = (label.textContent || "").trim();
    if (!proficiencyLabels.test(text)) continue;

    let btn = null;
    if (label.htmlFor) {
      const target = document.getElementById(label.htmlFor);
      if (target && (target.tagName === "BUTTON" || target.getAttribute("aria-haspopup") === "listbox")) {
        btn = target;
      }
    }
    if (!btn) {
      let parent = label.parentElement;
      for (let i = 0; i < 4 && parent; i++) {
        const candidate = parent.querySelector('button[aria-haspopup="listbox"], button');
        if (candidate) {
          btn = candidate;
          break;
        }
        parent = parent.parentElement;
      }
    }

    if (!btn) continue;

    const currentText = (btn.textContent || "").trim();
    if (/select one|^$/i.test(currentText)) {
      const ok = await selectWorkdayDropdown(btn, [/\bfluent\b/i, /\badvanced\b/i]);
      if (ok) fixedLanguages++;
    }
  }

  const summary = [];
  if (fixedExperiences) summary.push(`${fixedExperiences} experiencia(s)`);
  if (fixedIdentity) summary.push(`${fixedIdentity} nombre/apellido`);
  if (fixedPhones) summary.push(`${fixedPhones} teléfono(s)`);
  if (fixedLanguages) summary.push(`${fixedLanguages} ajuste(s) de idioma`);

  return summary.length
    ? `Listo: se corrigieron ${summary.join(", ")}.`
    : "No se encontraron campos por corregir.";
}