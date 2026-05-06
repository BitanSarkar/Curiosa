/**
 * Rendering helpers.
 * Stories arrive as long-form objects:
 *   { id, topic, title, subtitle, body[], image{url,credit,alt},
 *     source{name,url}, readingMinutes, generatedAt }
 */
(function () {
  const TOPICS = {
    fiction:    { label: "Fiction & Authors",  color: "var(--topic-fiction)" },
    history:    { label: "History",            color: "var(--topic-history)" },
    political:  { label: "Political",          color: "var(--topic-political)" },
    science:    { label: "Science",            color: "var(--topic-science)" },
    biology:    { label: "Biology",            color: "var(--topic-biology)" },
    tech:       { label: "Technology",         color: "var(--topic-tech)" },
    bizarre:    { label: "Bizarre & Weird",    color: "var(--topic-bizarre)" },
    maths:      { label: "Mathematics",        color: "var(--topic-maths)" },
    news:       { label: "Recent News",        color: "var(--topic-news)" },
    philosophy: { label: "Philosophy",         color: "var(--topic-philosophy)" }
  };

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = String(str ?? "");
    return div.innerHTML;
  }

  function paragraphsHtml(body) {
    if (!Array.isArray(body)) return `<p>${escapeHtml(body)}</p>`;
    // bodyIdx matches the index used by CuriosaReader so it can highlight by
    // querying p/blockquote/h2 elements in order (dividers are skipped).
    let paraEl = 0;
    return body
      .map((para) => {
        const trimmed = String(para).trim();
        if (trimmed === "***" || trimmed === "---") {
          return `<div class="article-divider">✦ ✦ ✦</div>`;
        }
        if (trimmed.startsWith("> ")) {
          return `<blockquote>${escapeHtml(trimmed.slice(2))}</blockquote>`;
        }
        if (trimmed.startsWith("## ")) {
          return `<h2>${escapeHtml(trimmed.slice(3))}</h2>`;
        }
        return `<p>${escapeHtml(trimmed)}</p>`;
      })
      .join("");
  }

  function snippetText(body, n = 180) {
    const text = Array.isArray(body) ? body.join(" ") : String(body || "");
    return text.length > n ? text.slice(0, n).trimEnd() + "…" : text;
  }

  function topicMeta(topicKey) {
    return TOPICS[topicKey] || { label: "Curiosa", color: "var(--color-accent)" };
  }

  function formatDate(ts) {
    if (!ts) return "";
    const d = new Date(ts);
    return d.toLocaleDateString(undefined, {
      month: "short", day: "numeric", year: "numeric"
    });
  }

  function readingMinutes(story) {
    if (story.readingMinutes) return story.readingMinutes;
    const text = Array.isArray(story.body) ? story.body.join(" ") : String(story.body || "");
    const words = text.trim().split(/\s+/).length;
    return Math.max(1, Math.round(words / 220));
  }

  function heroHtml(story) {
    if (story.image && story.image.url) {
      return `
        <img class="article-image"
             src="${escapeHtml(story.image.url)}"
             alt="${escapeHtml(story.image.alt || story.title)}"
             loading="eager"
             onerror="this.outerHTML='<div class=\\'article-hero-no-image\\'>✦</div>'">
      `;
    }
    return `<div class="article-hero-no-image">✦</div>`;
  }

  function sourceHtml(source) {
    if (!source) return "";
    if (typeof source === "string") return escapeHtml(source);
    if (source.url) {
      return `<a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.name || source.url)}</a>`;
    }
    return escapeHtml(source.name || "");
  }

  const UI = {
    /** Long-form article render into the today view. */
    renderArticle(story, container, { pinned }) {
      const topic = topicMeta(story.topic);
      container.style.setProperty("--topic-color", topic.color);
      const minutes = readingMinutes(story);
      const credit = story.image && story.image.credit ? story.image.credit : null;

      const pinLabel = pinned ? "✓ Pinned" : "✦ Pin";

      container.innerHTML = `
        <header class="article-hero">
          ${heroHtml(story)}
          <div class="article-hero-overlay">
            <span class="article-topic">${escapeHtml(topic.label)}</span>
            <h1 class="article-title">${escapeHtml(story.title)}</h1>
            ${story.subtitle ? `<p class="article-subtitle">${escapeHtml(story.subtitle)}</p>` : ""}
            <div class="article-meta">
              <span>⏱ ${minutes} min read</span>
              <span class="article-meta-dot"></span>
              <span>${formatDate(story.generatedAt)}</span>
            </div>
          </div>
        </header>

        <!-- Quick-action strip — visible immediately below the hero -->
        <div class="article-action-strip">
          <button class="strip-btn ${pinned ? "is-pinned" : ""}"
                  data-action="pin" data-id="${escapeHtml(story.id)}"
                  aria-label="${pinned ? "Unpin story" : "Pin story"}">
            ${pinLabel}
          </button>
          <button class="strip-btn reader-listen-btn" data-action="listen"
                  aria-label="Listen to this story">
            ◎ Listen
          </button>
          <select class="reader-voice-select" aria-label="Narrator voice" title="Choose narrator voice">
            <option value="Joanna">Joanna 🇺🇸</option>
            <option value="Matthew">Matthew 🇺🇸</option>
            <option value="Ruth">Ruth 🇺🇸</option>
            <option value="Stephen">Stephen 🇺🇸</option>
            <option value="Amy">Amy 🇬🇧</option>
            <option value="Brian">Brian 🇬🇧</option>
            <option value="Emma">Emma 🇬🇧</option>
            <option value="Aria">Aria 🇳🇿</option>
          </select>
          <div class="strip-size-group" aria-label="Text size">
            <button class="strip-btn strip-size-btn" data-action="text-smaller"
                    aria-label="Smaller text" title="Smaller text">A−</button>
            <button class="strip-btn strip-size-btn" data-action="text-larger"
                    aria-label="Larger text" title="Larger text">A+</button>
          </div>
          <button class="strip-btn strip-next-btn" data-action="reroll"
                  aria-label="Another story" title="Another story">
            ↻
          </button>
        </div>

        <div class="article-body">
          ${paragraphsHtml(story.body)}
        </div>
        <footer class="article-footer">
          <p class="article-source">Source: ${sourceHtml(story.source)}</p>
          ${credit ? `<p class="article-image-credit">Image: ${escapeHtml(credit)}</p>` : ""}
          <div class="article-actions">
            <button class="btn btn-primary ${pinned ? "is-pinned" : ""}"
                    data-action="pin"
                    data-id="${escapeHtml(story.id)}">
              ${pinned ? "✓ Pinned" : "✦ Pin this"}
            </button>
            <button class="btn btn-ghost reader-listen-btn" data-action="listen"
                    aria-label="Listen to this story">
              ◎ Listen
            </button>
            <button class="btn btn-ghost strip-next-btn" data-action="reroll"
                    aria-label="Another story" title="Another story">↻</button>
          </div>
        </footer>
      `;
    },

    renderPinnedList(pinned, listEl, emptyEl) {
      if (!pinned.length) {
        listEl.innerHTML = "";
        emptyEl.hidden = false;
        return;
      }
      emptyEl.hidden = true;
      listEl.innerHTML = pinned
        .map((story) => {
          const topic = topicMeta(story.topic);
          const thumb = story.image && story.image.url
            ? `<img src="${escapeHtml(story.image.url)}" alt="">`
            : `<div class="pinned-card-thumb-empty">✦</div>`;
          return `
            <article class="pinned-card" data-id="${escapeHtml(story.id)}"
                     style="--topic-color: ${topic.color}">
              <div class="pinned-card-thumb">${thumb}</div>
              <div class="pinned-card-content">
                <div class="pinned-card-head">
                  <span class="pinned-topic">${escapeHtml(topic.label)}</span>
                  <button class="pinned-remove"
                          data-action="unpin"
                          data-id="${escapeHtml(story.id)}"
                          title="Remove">remove</button>
                </div>
                <h3 class="pinned-card-title">${escapeHtml(story.title)}</h3>
                <p class="pinned-card-snippet">${escapeHtml(snippetText(story.body))}</p>
                <div class="pinned-card-foot">
                  <span>${escapeHtml((story.source && story.source.name) || "")}</span>
                  <span>${formatDate(story.pinnedAt)}</span>
                </div>
              </div>
            </article>
          `;
        })
        .join("");
    },

    renderModal(story, modalBody) {
      const topic = topicMeta(story.topic);
      const credit = story.image && story.image.credit ? story.image.credit : null;
      const minutes = readingMinutes(story);

      modalBody.style.setProperty("--topic-color", topic.color);
      modalBody.innerHTML = `
        <header class="article-hero">
          ${heroHtml(story)}
          <div class="article-hero-overlay">
            <span class="article-topic">${escapeHtml(topic.label)}</span>
            <h1 id="modal-title" class="article-title">${escapeHtml(story.title)}</h1>
            ${story.subtitle ? `<p class="article-subtitle">${escapeHtml(story.subtitle)}</p>` : ""}
            <div class="article-meta">
              <span>⏱ ${minutes} min read</span>
              <span class="article-meta-dot"></span>
              <span>Pinned ${formatDate(story.pinnedAt)}</span>
            </div>
          </div>
        </header>
        <div class="article-body">${paragraphsHtml(story.body)}</div>
        <footer class="article-footer">
          <p class="article-source">Source: ${sourceHtml(story.source)}</p>
          ${credit ? `<p class="article-image-credit">Image: ${escapeHtml(credit)}</p>` : ""}
        </footer>
      `;
    },

    setPinnedCount(el, n) {
      el.textContent = n > 0 ? String(n) : "";
      el.classList.toggle("is-zero", n === 0);
    },

    setActiveNav(activeBtn, allBtns) {
      allBtns.forEach((b) => b.classList.toggle("is-active", b === activeBtn));
    },

    showView(view, allViews) {
      allViews.forEach((v) => { v.hidden = v !== view; });
    }
  };

  window.CuriosaUI = UI;
  window.CuriosaTopics = TOPICS;
})();
