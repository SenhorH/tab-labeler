import "./styles.css";

const app = document.querySelector<HTMLDivElement>("#app");

if (app) {
  app.innerHTML = `
    <main class="popup-shell">
      <header>
        <p class="eyebrow">Tab Labeler</p>
        <h1>Browser Tab Renamer Extension</h1>
      </header>
      <section class="panel">
        <p class="muted">Loading current tab...</p>
      </section>
    </main>
  `;
}

