document.getElementById("fixBtn").addEventListener("click", async () => {
  const statusEl = document.getElementById("status");
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab?.id) {
    statusEl.textContent = "No se encontró la pestaña activa.";
    return;
  }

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

function fixWorkdayFields() {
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

  const titleInputs = Array.from(
    document.querySelectorAll('input[data-automation-id*="jobTitle"], input[id*="jobTitle"]')
  );
  const companyInputs = Array.from(
    document.querySelectorAll('input[data-automation-id*="company"], input[id*="company"]')
  );

  const processedPairs = new Set();
  let fixed = 0;

  // 1. Caso habitual: texto concatenado en Job Title
  for (const titleInput of titleInputs) {
    const parsed = splitValue(titleInput.value);
    if (!parsed) continue;

    const companyInput = findNearbyCompanyInput(titleInput);
    if (!companyInput) continue;

    const pairKey = `${companyInput.id || companyInput.name || companyInputs.indexOf(companyInput)}|${titleInput.id || titleInput.name || titleInputs.indexOf(titleInput)}`;
    processedPairs.add(pairKey);

    const companyEmpty = !companyInput.value.trim();
    if (companyEmpty || companyInput.value.includes("|")) {
      setNativeValue(companyInput, parsed.company);
    }
    setNativeValue(titleInput, parsed.title);
    fixed++;
  }

  // 2. Caso inverso: texto concatenado en Company y Job Title vacío (o también con '|')
  for (const companyInput of companyInputs) {
    const parsed = splitValue(companyInput.value);
    if (!parsed) continue;

    const titleInput = findNearbyTitleInput(companyInput);
    if (!titleInput) continue;

    const pairKey = `${companyInput.id || companyInput.name || companyInputs.indexOf(companyInput)}|${titleInput.id || titleInput.name || titleInputs.indexOf(titleInput)}`;
    if (processedPairs.has(pairKey)) continue;

    const titleEmpty = !titleInput.value.trim();
    if (titleEmpty || titleInput.value.includes("|")) {
      setNativeValue(companyInput, parsed.company);
      setNativeValue(titleInput, parsed.title);
      fixed++;
    }
  }

  return fixed > 0
    ? `Listo: se corrigieron ${fixed} experiencia(s).`
    : "No se encontraron campos con '|' por separar.";
}