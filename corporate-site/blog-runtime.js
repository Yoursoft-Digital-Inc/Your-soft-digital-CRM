(() => {
  const root = document.querySelector("[data-blog-list]");
  if (!root) return;
  const search = document.querySelector(".blog-search-input");
  const buttons = [...root.querySelectorAll("[data-blog-filter]")];
  const cards = [...root.querySelectorAll("[data-blog-category]")];
  let category = "All";
  const update = () => {
    const query = (search?.value || "").trim().toLocaleLowerCase();
    let count = 0;
    for (const card of cards) {
      const matches = (category === "All" || category === card.dataset.blogCategory)
        && card.textContent.toLocaleLowerCase().includes(query);
      card.hidden = !matches;
      if (matches) count++;
    }
    root.querySelector(".zb-result-count").textContent = `${count} ${count === 1 ? "article" : "articles"}`;
    root.querySelector(".zb-empty").hidden = count !== 0;
    buttons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.blogFilter === category)));
  };
  search?.addEventListener("input", update);
  buttons.forEach(button => button.addEventListener("click", () => { category = button.dataset.blogFilter; update(); }));
  root.querySelector("[data-blog-clear]").addEventListener("click", () => {
    category = "All";
    if (search) search.value = "";
    update();
    search?.focus();
  });
  update();
})();
