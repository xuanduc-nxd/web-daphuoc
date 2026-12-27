(() => {
  "use strict";
  const toast = (message) => {
    const element = document.getElementById("ui-toast");
    if (!element) return;
    element.textContent = message;
    element.hidden = false;
    clearTimeout(element.hideTimer);
    element.hideTimer = setTimeout(() => {
      element.hidden = true;
    }, 3500);
  };
  const normalize = (value) =>
    String(value)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLocaleLowerCase("vi")
      .trim();
  const menu = document.getElementById("mobileMenu");
  const toggle = document.getElementById("menuToggle");
  const backdrop = document.querySelector("[data-menu-backdrop]");
  const mobile = window.matchMedia("(max-width: 1099px)");
  const closeSubmenus = (except = null) => {
    document.querySelectorAll(".submenu-toggle").forEach((button) => {
      if (button === except) return;
      button.setAttribute("aria-expanded", "false");
      const submenu = document.getElementById(button.getAttribute("aria-controls"));
      if (submenu) submenu.hidden = true;
    });
  };
  const setMenu = (open) => {
    if (!menu || !toggle) return;
    if (!open) closeSubmenus();
    menu.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Đóng menu" : "Mở menu");
    toggle.innerHTML =
      '<i class="ph ph-' + (open ? "x" : "list") + '" aria-hidden="true"></i>';
    document.body.classList.toggle("menu-open", open);
    if (backdrop) backdrop.hidden = !open;
  };
  toggle?.addEventListener("click", () =>
    setMenu(toggle.getAttribute("aria-expanded") !== "true"),
  );
  backdrop?.addEventListener("click", () => {
    setMenu(false);
    toggle?.focus();
  });
  mobile.addEventListener("change", () => setMenu(false));
  document.querySelectorAll(".submenu-toggle").forEach((button) => {
    button.addEventListener("click", () => {
      const submenu = document.getElementById(
        button.getAttribute("aria-controls"),
      );
      // Pointer hover may have opened the desktop menu before the click lands.
      if (!mobile.matches && button.getAttribute("aria-expanded") === "true") return;
      const open = button.getAttribute("aria-expanded") !== "true";
      if (open) closeSubmenus(button);
      button.setAttribute("aria-expanded", String(open));
      if (submenu) submenu.hidden = !open;
    });
  });
  document.querySelectorAll(".has-submenu").forEach((item) => {
    const button = item.querySelector(".submenu-toggle");
    const submenu = item.querySelector(".nav-submenu");
    item.addEventListener("pointerenter", () => {
      if (!mobile.matches) {
        closeSubmenus(button);
        submenu.hidden = false;
        button.setAttribute("aria-expanded", "true");
      }
    });
    item.addEventListener("pointerleave", () => {
      if (!mobile.matches && !item.contains(document.activeElement)) {
        submenu.hidden = true;
        button.setAttribute("aria-expanded", "false");
      }
    });
    item.addEventListener("focusout", (event) => {
      // Collapsing an in-flow mobile submenu during pointerdown moves the next
      // button before click, so mobile menus close through click/Escape instead.
      if (mobile.matches) return;
      if (!item.contains(event.relatedTarget)) {
        submenu.hidden = true;
        button.setAttribute("aria-expanded", "false");
      }
    });
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".has-submenu")) {
      closeSubmenus();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      document
        .querySelectorAll('.submenu-toggle[aria-expanded="true"]')
        .forEach((button) => {
          button.setAttribute("aria-expanded", "false");
          document.getElementById(button.getAttribute("aria-controls")).hidden =
            true;
          button.focus();
        });
      if (toggle?.getAttribute("aria-expanded") === "true") {
        setMenu(false);
        toggle.focus();
      }
    }
    if (
      event.key === "Tab" &&
      mobile.matches &&
      toggle?.getAttribute("aria-expanded") === "true"
    ) {
      const elements = [toggle, ...menu.querySelectorAll("a,button")].filter(
        (el) => el.getClientRects().length,
      );
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (!event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        elements[1]?.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });
  document.querySelectorAll("img[data-fallback]").forEach((img) => {
    const fallback = () => {
      if (img.dataset.fallbackUsed) return;
      img.dataset.fallbackUsed = "true";
      img.removeAttribute("srcset");
      img.removeAttribute("sizes");
      img.src = img.dataset.fallback;
    };
    img.addEventListener("error", fallback);
    if (img.complete && img.naturalWidth === 0) fallback();
  });
  document.querySelectorAll("[data-collection]").forEach((collection) => {
    const items = [...collection.querySelectorAll("[data-filter-item]")];
    if (!items.length) return;
    const input = collection.querySelector("[data-search-input]");
    const category = collection.querySelector("[data-category-filter]");
    const year = collection.querySelector("[data-year-filter]");
    const sort = collection.querySelector("[data-sort-input]");
    const count = collection.querySelector("[data-result-count]");
    const empty = collection.querySelector("[data-filter-empty]");
    const pagination = collection.querySelector("[data-pagination]");
    const pageSize = Number(collection.dataset.pageSize || 6);
    const searchText = new Map(items.map(item => [item, normalize(item.dataset.search || item.textContent)]));
    let lastSort;
    let ordered = items;
    let currentPage = 1;
    const restore = () => {
      const query = new URL(location.href).searchParams;
      if (input) input.value = query.get("q") || "";
      if (category) category.value = query.get("category") || "";
      if (year) year.value = query.get("year") || "";
      if (sort) sort.value = query.get("sort") || "newest";
      currentPage = Math.max(1, Number(query.get("page")) || 1);
    };
    const save = () => {
      const url = new URL(location.href);
      for (const [key, value] of [
        ["q", input?.value.trim()],
        ["category", category?.value],
        ["year", year?.value],
        ["sort", sort?.value === "newest" ? "" : sort?.value],
        ["page", currentPage > 1 ? currentPage : ""],
      ]) {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      history.replaceState(null, "", url);
    };
    const render = (persist = true) => {
      const words = normalize(input?.value || "")
        .split(/\s+/)
        .filter(Boolean);
      const order = sort?.value || "newest";
      if (lastSort !== order) {
        lastSort = order;
        const previous = ordered;
        const pinFirst = collection.hasAttribute("data-pin-first");
        const collator = order === "az" ? new Intl.Collator("vi") : null;
        ordered = [...items].sort((a, b) => {
          const pinned = pinFirst ? Number(b.dataset.pinned || 0) - Number(a.dataset.pinned || 0) : 0;
          if (pinned) return pinned;
          if (collator) return collator.compare(a.dataset.search || a.textContent, b.dataset.search || b.textContent);
          const diff = Number(a.dataset.date || 0) - Number(b.dataset.date || 0);
          return order === "oldest" ? diff : -diff;
        });
        if (!ordered.every((item, i) => item === previous[i])) {
          ordered.forEach(item => item.parentElement.appendChild(item));
        }
      }
      const filtered = ordered.filter(item =>
        words.every(word => searchText.get(item).includes(word)) &&
        (!category?.value || item.dataset.category === category.value) &&
        (!year?.value || item.dataset.year === year.value),
      );
      const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
      currentPage = Math.min(currentPage, pages);
      const visible = new Set(filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize));
      items.forEach(item => {
        const hidden = !visible.has(item);
        if (item.hidden !== hidden) item.hidden = hidden;
      });
      if (count)
        count.textContent =
          filtered.length +
          " " +
          (collection.dataset.resultLabel || "bài viết");
      if (empty) empty.hidden = filtered.length > 0;
      const active = Boolean(
        input?.value ||
        category?.value ||
        year?.value ||
        (sort && sort.value !== "newest"),
      );
      collection.querySelectorAll("[data-reset-filters]").forEach((button) => {
        if (button.closest(".collection-summary")) button.hidden = !active;
      });
      if (pagination) {
        pagination.replaceChildren();
        pagination.hidden = pages < 2;
        if (pages > 1) {
          const addButton = (label, page, disabled, selected = false, accessibleLabel = "") => {
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = label;
            button.disabled = disabled;
            button.setAttribute(
              "aria-label",
              accessibleLabel || (/^\d+$/.test(label) ? "Trang " + label : label),
            );
            if (accessibleLabel) button.classList.add("pagination-direction");
            if (selected) button.setAttribute("aria-current", "page");
            button.addEventListener("click", () => {
              currentPage = page;
              render();
              collection.scrollIntoView({
                behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
                  ? "instant"
                  : "smooth",
                block: "start",
              });
              collection
                .querySelector("[data-filter-item]:not([hidden]) a")
                ?.focus({ preventScroll: true });
            });
            pagination.appendChild(button);
          };
          addButton("‹", currentPage - 1, currentPage === 1, false, "Trang trước");
          for (let page = 1; page <= pages; page++) {
            if (
              page === 1 ||
              page === pages ||
              Math.abs(page - currentPage) <= 1
            )
              addButton(String(page), page, false, page === currentPage);
            else if (page === currentPage - 2 || page === currentPage + 2) {
              const gap = document.createElement("span");
              gap.textContent = "…";
              pagination.appendChild(gap);
            }
          }
          addButton("›", currentPage + 1, currentPage === pages, false, "Trang sau");
        }
      }
      if (persist) save();
    };
    [input, category, year, sort].filter(Boolean).forEach((control) =>
      control.addEventListener(control === input ? "input" : "change", () => {
        currentPage = 1;
        render();
      }),
    );
    collection.querySelectorAll("[data-blog-category]").forEach((button) =>
      button.addEventListener("click", () => {
        if (!category) return;
        category.value = button.dataset.blogCategory || "";
        category.dispatchEvent(new Event("change", { bubbles: true }));
        collection.querySelectorAll("[data-blog-category]").forEach((tab) => {
          const selected = tab === button;
          tab.classList.toggle("is-active", selected);
          tab.setAttribute("aria-pressed", String(selected));
        });
      }),
    );
    collection.querySelectorAll("[data-reset-filters]").forEach((button) =>
      button.addEventListener("click", () => {
        if (input) input.value = "";
        if (category) category.value = "";
        if (year) year.value = "";
        if (sort) sort.value = "newest";
        collection.querySelectorAll("[data-blog-category]").forEach((tab) => {
          const selected = !tab.dataset.blogCategory;
          tab.classList.toggle("is-active", selected);
          tab.setAttribute("aria-pressed", String(selected));
        });
        currentPage = 1;
        render();
        input?.focus();
      }),
    );
    restore();
    collection.querySelectorAll("[data-blog-category]").forEach((tab) => {
      const selected = (tab.dataset.blogCategory || "") === (category?.value || "");
      tab.classList.toggle("is-active", selected);
      tab.setAttribute("aria-pressed", String(selected));
    });
    render(false);
    window.addEventListener("popstate", () => {
      restore();
      render(false);
    });
  });
  document.querySelectorAll("[data-blog-form]").forEach((form) => {
    const content = form.querySelector('[name="content"]');
    const counter = form.querySelector("[data-blog-counter]");
    const submit = form.querySelector('button[type="submit"]');
    content?.addEventListener("input", () => {
      if (counter) counter.textContent = `${[...content.value].length.toLocaleString("vi-VN")} / 5.000 ký tự`;
    });
    form.addEventListener("submit", (event) => {
      if (!form.reportValidity()) {
        event.preventDefault();
        return;
      }
      if (submit) {
        submit.disabled = true;
        submit.dataset.originalLabel = submit.textContent;
        submit.textContent = "Đang gửi chia sẻ…";
      }
    });
  });
  document.querySelectorAll("[data-article-gallery], [data-shining-slider]").forEach((gallery) => {
    const track = gallery.querySelector("[data-gallery-track]");
    const controls = gallery.querySelector(".article-gallery-controls");
    const previous = gallery.querySelector("[data-gallery-scroll-previous]");
    const next = gallery.querySelector("[data-gallery-scroll-next]");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const updateControls = () => {
      const limit = Math.max(0, track.scrollWidth - track.clientWidth);
      controls.hidden = limit < 2;
      previous.disabled = track.scrollLeft <= 1;
      next.disabled = track.scrollLeft >= limit - 1;
    };
    const move = (direction) => {
      const item = track.firstElementChild;
      const gap = parseFloat(getComputedStyle(track).gap) || 0;
      track.scrollBy({
        left: direction * ((item?.getBoundingClientRect().width || track.clientWidth) + gap),
        behavior: reducedMotion.matches ? "auto" : "smooth",
      });
    };
    previous.addEventListener("click", () => move(-1));
    next.addEventListener("click", () => move(1));
    track.addEventListener("scroll", updateControls, { passive: true });
    track.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      move(event.key === "ArrowLeft" ? -1 : 1);
    });
    window.addEventListener("resize", updateControls);
    requestAnimationFrame(updateControls);
  });
  const imageDialog = document.getElementById("image-dialog");
  let activeGallery = [];
  let activeGalleryIndex = 0;
  const showGalleryImage = () => {
    const button = activeGallery[activeGalleryIndex];
    if (!button || !imageDialog) return;
    const source = button.querySelector("img");
    const img = document.getElementById("image-dialog-image");
    img.src = button.dataset.lightbox || source?.currentSrc;
    img.alt = source?.alt || "Ảnh hoạt động";
    document.getElementById("image-dialog-caption").textContent =
      activeGallery.length > 1
        ? `${activeGalleryIndex + 1}/${activeGallery.length} · ${img.alt}`
        : img.alt;
  };
  const changeGalleryImage = (step) => {
    if (activeGallery.length < 2) return;
    activeGalleryIndex =
      (activeGalleryIndex + step + activeGallery.length) % activeGallery.length;
    showGalleryImage();
  };
  document.querySelectorAll("[data-lightbox]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!imageDialog) return;
      activeGallery = button.dataset.galleryGroup
        ? [...document.querySelectorAll("[data-lightbox][data-gallery-group]")].filter(
            (item) => item.dataset.galleryGroup === button.dataset.galleryGroup,
          )
        : [button];
      activeGalleryIndex = activeGallery.indexOf(button);
      imageDialog.querySelector("[data-gallery-previous]").hidden = activeGallery.length < 2;
      imageDialog.querySelector("[data-gallery-next]").hidden = activeGallery.length < 2;
      showGalleryImage();
      imageDialog.showModal();
    });
  });
  imageDialog?.querySelector("[data-gallery-previous]")?.addEventListener("click", () => changeGalleryImage(-1));
  imageDialog?.querySelector("[data-gallery-next]")?.addEventListener("click", () => changeGalleryImage(1));
  imageDialog?.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      changeGalleryImage(event.key === "ArrowLeft" ? -1 : 1);
    }
  });
  let gallerySwipeStart = null;
  imageDialog?.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" || activeGallery.length < 2) return;
    gallerySwipeStart = { x: event.clientX, y: event.clientY, id: event.pointerId };
  });
  imageDialog?.addEventListener("pointerup", (event) => {
    if (!gallerySwipeStart || gallerySwipeStart.id !== event.pointerId) return;
    const deltaX = event.clientX - gallerySwipeStart.x;
    const deltaY = event.clientY - gallerySwipeStart.y;
    gallerySwipeStart = null;
    if (Math.abs(deltaX) < 48 || Math.abs(deltaX) <= Math.abs(deltaY)) return;
    changeGalleryImage(deltaX < 0 ? 1 : -1);
  });
  imageDialog?.addEventListener("pointercancel", () => { gallerySwipeStart = null; });
  document
    .querySelectorAll("[data-close-dialog]")
    .forEach((button) =>
      button.addEventListener("click", () => button.closest("dialog").close()),
    );
  document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      )
        dialog.close();
    });
  });
  document
    .querySelectorAll("[data-share], [data-copy-link]")
    .forEach((button) => {
      button.addEventListener("click", async () => {
        try {
          if (button.hasAttribute("data-share") && navigator.share) {
            await navigator.share({
              title: document.title,
              url: location.href,
            });
            return;
          }
          if (navigator.clipboard?.writeText)
            await navigator.clipboard.writeText(location.href);
          else {
            const input = document.createElement("textarea");
            input.value = location.href;
            input.style.position = "fixed";
            input.style.opacity = "0";
            document.body.appendChild(input);
            input.select();
            const copied = document.execCommand("copy");
            input.remove();
            if (!copied) throw new Error("copy");
          }
          toast("Đã sao chép liên kết bài viết");
        } catch (error) {
          if (error.name !== "AbortError")
            toast(
              "Chưa sao chép được. Bạn có thể sao chép địa chỉ trên trình duyệt.",
            );
        }
      });
    });
  document.querySelectorAll("[data-support-choice]").forEach((button) => {
    button.addEventListener("click", () => {
      document
        .querySelectorAll("[data-support-choice]")
        .forEach((choice) =>
          choice.setAttribute("aria-pressed", String(choice === button)),
        );
      document.querySelectorAll("[data-support-panel]").forEach((panel) => {
        panel.hidden =
          panel.dataset.supportPanel !== button.dataset.supportChoice;
      });
    });
  });
  document.querySelectorAll("[data-hero-carousel]").forEach((carousel) => {
    const slides = [...carousel.querySelectorAll("[data-hero-slide]")];
    const dots = [...carousel.querySelectorAll("[data-hero-dot]")];
    if (slides.length < 2) return;
    let index = 0;
    let timer = null;
    const show = (nextIndex) => {
      index = (nextIndex + slides.length) % slides.length;
      slides.forEach((slide, idx) => {
        const active = idx === index;
        slide.hidden = !active;
        slide.classList.toggle("is-active", active);
      });
      dots.forEach((dot, idx) => {
        const active = idx === index;
        dot.classList.toggle("is-active", active);
        dot.setAttribute("aria-current", String(active));
      });
      const count = carousel.querySelector("[data-hero-count]");
      if (count) count.textContent = `${index + 1} / ${slides.length}`;
    };
    carousel.querySelectorAll("[data-hero-prev]").forEach((btn) =>
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        show(index - 1);
      }),
    );
    carousel.querySelectorAll("[data-hero-next]").forEach((btn) =>
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        show(index + 1);
      }),
    );
    dots.forEach((dot, idx) =>
      dot.addEventListener("click", () => show(idx)),
    );
    let touchStartX = null;
    carousel.addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "touch") return;
      touchStartX = event.clientX;
    }, { passive: true });
    carousel.addEventListener("pointerup", (event) => {
      if (touchStartX === null || event.pointerType !== "touch") return;
      const distance = event.clientX - touchStartX;
      touchStartX = null;
      if (Math.abs(distance) < 45) return;
      show(index + (distance < 0 ? 1 : -1));
    }, { passive: true });
    carousel.addEventListener("pointercancel", () => { touchStartX = null; }, { passive: true });
    const startAuto = () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      clearInterval(timer);
      timer = setInterval(() => show(index + 1), 5500);
    };
    const stopAuto = () => clearInterval(timer);
    carousel.addEventListener("pointerenter", stopAuto);
    carousel.addEventListener("pointerleave", startAuto);
    carousel.addEventListener("focusin", stopAuto);
    carousel.addEventListener("focusout", startAuto);
    startAuto();
  });

  const initStudentDirectory = () => {
    const root = document.querySelector("[data-student-directory]");
    if (!root) return;
    const cards = [...root.querySelectorAll("[data-student-card]")];
    const search = root.querySelector("[data-student-search]");
    const major = root.querySelector("[data-student-major]");
    const school = root.querySelector("[data-student-school]");
    const sort = root.querySelector("[data-student-sort]");
    const grid = root.querySelector(".student-grid");
    const status = root.querySelector("[data-student-status]");
    const emptyState = root.querySelector("[data-student-empty]");
    const pagination = root.querySelector("[data-student-pagination]");
    if (!search || !major || !school || !sort || !grid || !status || !emptyState || !pagination) return;

    const update = () => {
      const query = normalize(search.value);
      const selectedMajor = normalize(major.value);
      const selectedSchool = normalize(school.value);
      const filtered = cards.filter((card) =>
        normalize(card.dataset.search).includes(query) &&
        (!selectedMajor || normalize(card.dataset.major) === selectedMajor) &&
        (!selectedSchool || normalize(card.dataset.school) === selectedSchool)
      );
      const mode = sort.value;
      const ordered = [...filtered].sort((a, b) =>
        mode === "name" ? a.dataset.name.localeCompare(b.dataset.name, "vi") :
          mode === "school" ? a.dataset.school.localeCompare(b.dataset.school, "vi") :
            cards.indexOf(a) - cards.indexOf(b)
      );
      ordered.forEach((card) => { card.hidden = false; grid.append(card); });
      cards.filter((card) => !filtered.includes(card)).forEach((card) => { card.hidden = true; grid.append(card); });
      root.querySelector("[data-student-count]").textContent = String(
        query || selectedMajor || selectedSchool ? filtered.length : root.querySelector("[data-student-count]").dataset.total
      );
      status.textContent = query || selectedMajor || selectedSchool
        ? `Hiển thị ${filtered.length} trên ${cards.length} sinh viên trong trang này`
        : "";
      emptyState.hidden = filtered.length > 0;
      pagination.hidden = Boolean(query || selectedMajor || selectedSchool || mode !== "default");
    };
    search.addEventListener("input", update);
    [major, school, sort].forEach((control) => control.addEventListener("change", update));
  };

  const initScrollEnhancements = () => {
    const header = document.querySelector(".site-header");

    let progressBar = null;
    if (header) {
      progressBar = document.createElement("div");
      progressBar.className = "scroll-progress-bar";
      progressBar.setAttribute("aria-hidden", "true");
      header.appendChild(progressBar);
    }

    const backToTop = document.createElement("button");
    backToTop.type = "button";
    backToTop.className = "back-to-top";
    backToTop.setAttribute("aria-label", "Cuộn lên đầu trang");
    backToTop.innerHTML =
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 15l-6-6-6 6"/></svg>';
    document.body.appendChild(backToTop);

    backToTop.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    let lastHeaderScrollY = window.scrollY;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const scrollY = window.scrollY || document.documentElement.scrollTop;
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        if (header) {
          const currentY = Math.min(Math.max(0, scrollY), maxScroll);
          if (currentY <= 15 || Math.abs(currentY - lastHeaderScrollY) >= 6) {
            header.classList.toggle("is-hidden", currentY > 15 && currentY > lastHeaderScrollY);
            lastHeaderScrollY = currentY;
          }
          header.classList.toggle("is-scrolled", scrollY > 15);
        }
        if (progressBar) {
          const progress =
            maxScroll > 0 ? Math.min(Math.max(scrollY / maxScroll, 0), 1) : 0;
          progressBar.style.transform = `scaleX(${progress})`;
        }
        backToTop.classList.toggle("is-visible", scrollY > 350);
        ticking = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    if (
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const selectors = [
      "[data-reveal]",
      ".reveal-on-scroll",
      ".foundation-about-copy",
      ".foundation-about-media",
      ".foundation-heading",
      ".foundation-activity-card",
      ".foundation-notice",
      ".foundation-student-card",
      ".foundation-empty",
      ".foundation-thanks-panel",
      ".tsnt-section-header",
      ".tsnt-section-header-row",
      ".section-heading",
      ".home-section-heading",
      ".tsnt-showcase-box",
      ".tsnt-impact-card",
      ".home-activity-card",
      ".home-activities-empty",
      ".tsnt-quick-card",
      ".tsnt-sponsor-card",
      ".tsnt-shining-card",
      ".news-card",
      ".team-card",
      ".student-card",
      ".honor-card",
      ".about-roadmap-card",
      ".about-support-inner > div",
      ".about-support-link",
      ".article-gallery",
      ".article-video",
      ".article-cover"
    ].join(", ");

    const targets = [...document.querySelectorAll(selectors)].filter(
      (el) => !el.closest("dialog, .dialog, [hidden], template")
    );

    if (!targets.length) return;

    document.documentElement.classList.add("has-scroll-reveal");

    const gridSelectors =
      ".card-grid, .tsnt-impact-grid, .tsnt-quick-cards, .tsnt-sponsors-grid, .tsnt-shining-grid, .news-grid, .team-grid, .students-grid, .sponsors-grid, .related-posts-grid, .home-activity-grid, .foundation-activity-grid, .foundation-student-grid, .foundation-notice-list, .about-roadmap-grid, .about-support-inner";

    const countsByGrid = new Map();
    targets.forEach((el) => {
      el.classList.add("reveal-init");
      const parentGrid = el.parentElement;
      if (parentGrid?.matches(gridSelectors)) {
        const idx = countsByGrid.get(parentGrid) || 0;
        countsByGrid.set(parentGrid, idx + 1);
        if (idx > 0 && !el.dataset.revealDelay) {
          el.style.setProperty(
            "--reveal-delay",
            `${Math.min(idx * 75, 450)}ms`
          );
        }
      }
    });

    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            obs.unobserve(entry.target);
            const cleanUp = () => {
              entry.target.classList.remove("reveal-init", "is-revealed");
              entry.target.style.removeProperty("--reveal-delay");
              entry.target.removeEventListener("transitionend", cleanUp);
            };
            entry.target.addEventListener("transitionend", cleanUp);
            setTimeout(cleanUp, 1000);
          }
        });
      },
      {
        rootMargin: "0px 0px -30px 0px",
        threshold: 0.08,
      }
    );

    targets.forEach((el) => observer.observe(el));
  };

  initStudentDirectory();
  initScrollEnhancements();
})();
