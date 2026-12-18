document.getElementById("fixBtn").addEventListener("click", async () => {
  const statusEl = document.getElementById("status");
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab?.id) {
    statusEl.textContent = "No se encontró la pestaña activa.";
    return;
  }

  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: fixWorkdayFields
  });

  statusEl.textContent = result || "Proceso finalizado.";
});

function fixWorkdayFields() {
  function setNativeValue(input, value) {
    const prototype = Object.getPrototypeOf(input);
    const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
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

    // Detecta si la izquierda es el cargo y la derecha la empresa
    const roleHints = /\b(engineer|developer|consultant|consultor|analyst|architect|manager|lead|senior|sr|specialist|director)\b/i;
    if (roleHints.test(left) && !roleHints.test(right)) {
      return { company: right, title: left };
    }
    return { company: left, title: right };
  }

  // En Workday, los bloques de experiencia suelen tener inputs con data-automation-id
  const titleInputs = Array.from(
    document.querySelectorAll('input[data-automation-id*="jobTitle"], input[id*="jobTitle"]')
  );

  let fixed = 0;

  for (const titleInput of titleInputs) {
    const parsed = splitValue(titleInput.value);
    if (!parsed) continue;

    // Busca el contenedor padre más cercano que tenga también el input de Company
    let container = titleInput.parentElement;
    let companyInput = null;
    for (let i = 0; i < 8 && container; i++) {
      companyInput = container.querySelector(
        'input[data-automation-id*="company"], input[id*="company"]'
      );
      if (companyInput) break;
      container = container.parentElement;
    }

    if (companyInput) {
      // Solo rellena Company si está vacío para no pisar datos buenos
      if (!companyInput.value.trim()) {
        setNativeValue(companyInput, parsed.company);
      }
      setNativeValue(titleInput, parsed.title);
      fixed++;
    }
  }

  return fixed > 0
    ? `Listo: se corrigieron ${fixed} experiencia(s).`
    : "No se encontraron campos con '|' por separar.";
}