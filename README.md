# Workday Autofill Fixer

Extensión de Chrome (Manifest V3) que separa automáticamente los campos combinados de `Empresa | Puesto` en el formulario de experiencia laboral de Workday (`*.myworkdayjobs.com`).

## Problema que resuelve
Al importar un CV en Workday, algunos portales colocan ambos datos juntos en `Job Title` (por ejemplo: `Empresa | Senior Data Engineer`) y dejan `Company` vacío. Esta extensión detecta ese patrón, separa ambos valores y actualiza el estado interno del formulario.

## Instalación en local
1. Clona o descarga este repositorio.
2. Abre `chrome://extensions` en Chrome.
3. Activa el **Modo de desarrollador**.
4. Pulsa **Cargar descomprimida** y selecciona la carpeta del proyecto.

## Uso
1. Entra a una oferta en Workday después de importar tu CV.
2. Haz clic en el icono de la extensión.
3. Pulsa **Separar Job Title y Company**.
4. Revisa los campos y pulsa **Save and Continue**.
