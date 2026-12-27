(() => {
  "use strict";
  const sidebar = document.getElementById("admin-sidebar");
  const menuButton = document.querySelector("[data-admin-menu]");
  const backdrop = document.querySelector("[data-admin-backdrop]");
  const setMenu = (open) => {
    sidebar?.classList.toggle("is-open", open);
    menuButton?.setAttribute("aria-expanded", String(open));
    menuButton?.setAttribute(
      "aria-label",
      open ? "Đóng menu quản trị" : "Mở menu quản trị",
    );
    if (backdrop) backdrop.hidden = !open;
    document.body.classList.toggle("menu-open", open);
    if (open) sidebar?.querySelector("[data-admin-close]")?.focus();
  };
  menuButton?.addEventListener("click", () =>
    setMenu(menuButton.getAttribute("aria-expanded") !== "true"),
  );
  backdrop?.addEventListener("click", () => {
    setMenu(false);
    menuButton?.focus();
  });
  document
    .querySelector("[data-admin-close]")
    ?.addEventListener("click", () => {
      setMenu(false);
      menuButton?.focus();
    });
  matchMedia("(min-width: 901px)").addEventListener("change", () =>
    setMenu(false),
  );
  document.addEventListener("keydown", (event) => {
    if (
      event.key === "Escape" &&
      menuButton?.getAttribute("aria-expanded") === "true"
    ) {
      setMenu(false);
      menuButton.focus();
    }
    if (
      event.key === "Tab" &&
      menuButton?.getAttribute("aria-expanded") === "true"
    ) {
      const elements = [...sidebar.querySelectorAll("a,button")].filter(
        (el) => el.getClientRects().length,
      );
      if (!event.shiftKey && document.activeElement === elements[0]) {
        event.preventDefault();
        elements[1]?.focus();
      } else if (event.shiftKey && document.activeElement === elements[0]) {
        event.preventDefault();
        elements.at(-1).focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === elements.at(-1)
      ) {
        event.preventDefault();
        elements[0].focus();
      }
    }
  });
  document
    .querySelector("[data-toggle-password]")
    ?.addEventListener("click", (event) => {
      const button = event.currentTarget;
      const input = document.querySelector('input[name="password"]');
      const visible = input.type === "password";
      input.type = visible ? "text" : "password";
      button.setAttribute("aria-pressed", String(visible));
      button.setAttribute(
        "aria-label",
        visible ? "Ẩn mật khẩu" : "Hiện mật khẩu",
      );
      button.innerHTML =
        '<i class="ph ph-' +
        (visible ? "eye-slash" : "eye") +
        '" aria-hidden="true"></i>';
    });
  const confirmation = document.getElementById("confirm-dialog");
  let pendingForm = null;
  document.querySelectorAll("form[data-confirm]").forEach((form) => {
    form.addEventListener("submit", (event) => {
      if (form.dataset.confirmed === "true") return;
      event.preventDefault();
      pendingForm = form;
      document.getElementById("confirm-message").textContent =
        form.dataset.confirm;
      confirmation.showModal();
      confirmation.querySelector("[data-confirm-cancel]").focus();
    });
  });
  confirmation
    ?.querySelector("[data-confirm-cancel]")
    ?.addEventListener("click", () => confirmation.close());
  confirmation
    ?.querySelector("[data-confirm-accept]")
    ?.addEventListener("click", () => {
      if (!pendingForm) return;
      const form = pendingForm;
      form.dataset.confirmed = "true";
      confirmation.close();
      form.requestSubmit();
    });
  confirmation?.addEventListener("close", () => {
    pendingForm = null;
  });
  const imageUrls = new Map();
  const releasePreview = input => {
    if (imageUrls.has(input)) URL.revokeObjectURL(imageUrls.get(input));
    imageUrls.delete(input);
  };
  document.querySelectorAll("[data-banner-remove]").forEach((checkbox) => {
    checkbox.addEventListener("change", () => {
      const card = checkbox.closest(".settings-slide-row");
      const url = card?.querySelector('input[name$="_slide[]"]');
      const preview = card?.querySelector("[data-image-preview]");
      const empty = card?.querySelector("[data-image-empty]");
      const input = card?.querySelector("[data-image-input]");
      if (url) url.value = checkbox.checked ? "" : url.dataset.original || "";
      if (checkbox.checked && input) { releasePreview(input); input.value = ""; input.setCustomValidity(""); }
      if (preview) { preview.src = preview.dataset.original || ""; preview.hidden = checkbox.checked; }
      if (empty) empty.hidden = !checkbox.checked;
    });
  });
  document.querySelectorAll("[data-image-input]").forEach((input) => {
    input.addEventListener("change", () => {
      input.setCustomValidity("");
      const card = input.closest(".settings-slide-row, .settings-image-card");
      const preview = input.closest("label")?.querySelector("[data-image-preview]")
        || card?.querySelector("[data-image-preview]")
        || input.closest("form")?.querySelector("[data-image-preview]");
      const empty = card?.querySelector("[data-image-empty]");
      const remove = card?.querySelector("[data-banner-remove]");
      const error = input.closest("label").querySelector("[data-image-error]");
      const file = input.files[0];
      if (error) {
        error.textContent = "";
        error.hidden = true;
      }
      if (!file) {
        releasePreview(input);
        if (preview && preview.dataset.original) {
          preview.src = preview.dataset.original;
          preview.hidden = false;
        } else if (preview) preview.hidden = true;
        if (empty) empty.hidden = Boolean(preview?.dataset.original);
        return;
      }
      if (
        !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(
          file.type,
        ) ||
        file.size > 10 * 1024 * 1024
      ) {
        const message = "Chọn ảnh JPG, PNG, WebP hoặc GIF tối đa 10 MB.";
        input.setCustomValidity(message);
        if (error) {
          error.textContent = message;
          error.hidden = false;
        }
        input.reportValidity();
        return;
      }
      releasePreview(input);
      const imageUrl = URL.createObjectURL(file);
      imageUrls.set(input, imageUrl);
      if (remove) { remove.checked = false; const saved = card?.querySelector('input[name$="_slide[]"]'); if (saved) saved.value = saved.dataset.original || ""; }
      if (empty) empty.hidden = true;
      const removeImage = input
        .closest("form")
        .querySelector('[name="remove_image"]');
      if (removeImage) removeImage.checked = false;
      if (preview) {
        preview.src = imageUrl;
        preview.hidden = false;
      }
    });
  });
  document
    .querySelector('[name="remove_image"]')
    ?.addEventListener("change", (event) => {
      const form = event.target.closest("form");
      const preview = form.querySelector("[data-image-preview]");
      const input = form.querySelector("[data-image-input]");
      if (event.target.checked) {
        input.value = "";
        input.setCustomValidity("");
        if (preview) preview.hidden = true;
      } else if (preview?.dataset.original) {
        preview.src = preview.dataset.original;
        preview.hidden = false;
      }
    });
  window.addEventListener("pagehide", event => {
    if (event.persisted) return;
    imageUrls.forEach((url) => URL.revokeObjectURL(url));
    imageUrls.clear();
  });
  const editor = document.querySelector("[data-post-editor]");
  const preview = document.getElementById("post-preview-dialog");
  if (editor) {
    const kind = editor.elements.namedItem("kind");
    const updateKind = () => {
      const value = kind?.value || "";
      editor.querySelectorAll("[data-kind-section]").forEach((section) => {
        section.hidden = section.dataset.kindSection !== value;
      });
      const singleImage = editor.querySelector("[data-single-image-section]");
      if (singleImage) singleImage.hidden = value === "activity";
    };
    kind?.addEventListener("change", updateKind);
    updateKind();
  }
  document.querySelectorAll("[data-gallery-input]").forEach((galleryInput) => {
    const galleryEditor = galleryInput.closest("form");
    const galleryNew = galleryEditor?.querySelector("[data-gallery-new]");
    const galleryError = galleryEditor?.querySelector("[data-gallery-error]");
    const supportsCover = galleryInput.hasAttribute("data-gallery-cover");
    let galleryUrls = [];
    const clearGalleryPreviews = () => {
      galleryUrls.forEach((url) => URL.revokeObjectURL(url));
      galleryUrls = [];
      galleryNew?.replaceChildren();
    };
    galleryInput?.addEventListener("change", () => {
      clearGalleryPreviews();
      galleryInput.setCustomValidity("");
      if (galleryError) galleryError.hidden = true;
      const files = [...galleryInput.files];
      const kept = [...galleryEditor.querySelectorAll("[data-gallery-item]")].filter(
        (item) => !item.querySelector('[name="gallery_remove[]"]')?.checked,
      ).length;
      if (
        files.length + kept > 20 ||
        files.some(
          (file) =>
            !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type) ||
            file.size > 10 * 1024 * 1024,
        )
      ) {
        const message = "Album tối đa 20 ảnh; mỗi ảnh là JPG, PNG, WebP hoặc GIF không quá 10 MB.";
        galleryInput.setCustomValidity(message);
        if (galleryError) {
          galleryError.textContent = message;
          galleryError.hidden = false;
        }
        galleryInput.reportValidity();
        return;
      }
      files.forEach((file, index) => {
        const url = URL.createObjectURL(file);
        galleryUrls.push(url);
        const item = document.createElement("div");
        item.className = "gallery-edit-item gallery-new-item";
        const img = document.createElement("img");
        img.src = url;
        img.alt = "Ảnh mới " + (index + 1);
        item.append(img);
        if (supportsCover) {
          const label = document.createElement("label");
          label.className = "gallery-choice";
          const radio = document.createElement("input");
          radio.type = "radio";
          radio.name = "gallery_cover";
          radio.value = "new:" + index;
          if (!galleryEditor.querySelector('[name="gallery_cover"]:checked')) radio.checked = true;
          label.append(radio, " Đặt làm ảnh đại diện");
          item.append(label);
        }
        galleryNew.appendChild(item);
      });
    });
    window.addEventListener("pagehide", event => { if (!event.persisted) clearGalleryPreviews(); });
  });
  document
    .querySelector("[data-post-preview]")
    ?.addEventListener("click", () => {
      const read = (name) => editor.elements.namedItem(name)?.value || "";
      preview.querySelector("[data-preview-title]").textContent =
        read("title") || "Bài viết chưa có tiêu đề";
      preview.querySelector("[data-preview-excerpt]").textContent =
        read("excerpt");
      preview.querySelector("[data-preview-content]").textContent =
        read("content");
      preview.querySelector("[data-preview-meta]").textContent = [
        read("role"),
        read("author"),
        read("date"),
      ]
        .filter(Boolean)
        .join(" · ");
      const image = editor.elements.namedItem("kind")?.value === "activity"
        ? editor.querySelector('[name="gallery_cover"]:checked')?.closest(".gallery-edit-item")?.querySelector("img")
        : editor.querySelector("[data-image-preview]");
      const previewImage = preview.querySelector("[data-preview-image]");
      previewImage.hidden = !image || image.hidden;
      if (image && !image.hidden) previewImage.src = image.src;
      preview.showModal();
    });
  document.querySelectorAll("[data-character-count]").forEach((counter) => {
    const input = document.getElementById(counter.dataset.characterCount);
    const update = () => {
      counter.textContent = [...input.value].length + " ký tự";
    };
    input?.addEventListener("input", update);
    if (input) update();
  });
  let dirty = false;
  const directUpload = document.currentScript?.hasAttribute("data-direct-upload");
  class UploadError extends Error {}

  async function prepareImages(data, button) {
    const images = [...data].filter(([, file]) => file instanceof File && file.name);
    if (!directUpload || !images.length) return data;
    const page = location.pathname.split("/").pop();
    const token = data.get("token");
    const issued = [];
    const control = async (action, field, extra) => {
      const response = await fetch("upload.php", {
        method: "POST", credentials: "same-origin", redirect: "error",
        body: new URLSearchParams({ action, page, field, token, ...extra }),
        signal: AbortSignal.timeout(30000),
      });
      const result = await response.json();
      if (!response.ok) throw new UploadError(result.error || "Không cấp được quyền tải ảnh.");
      return result;
    };
    for (const [name, file] of [...data]) if (file instanceof File) data.delete(name);
    try {
      for (const [, file] of images) {
        if (!file.size || file.size > 10 * 1024 * 1024 || !/^image\/(jpeg|png|gif|webp)$/.test(file.type)) {
          throw new UploadError("Chỉ nhận ảnh JPG, PNG, WebP hoặc GIF tối đa 10 MB.");
        }
      }
      for (let i = 0; i < images.length; i += 3) {
        if (button) button.textContent = "Đang tải ảnh " + (i + 1) + "/" + images.length + "…";
        const batch = await Promise.allSettled(images.slice(i, i + 3).map(async ([field, file]) => {
          const grant = await control("sign", field, { size: file.size, mime: file.type });
          issued.push([field, grant.ticket]);
          const body = new FormData();
          for (const [key, value] of Object.entries(grant.params)) body.append(key, value);
          body.append("file", file);
          const response = await fetch(grant.endpoint, {
            method: "POST", body, credentials: "omit", redirect: "error", signal: AbortSignal.timeout(120000),
          });
          if (!response.ok || (await response.json()).public_id !== grant.params.public_id) {
            throw new UploadError("Cloudinary không nhận được ảnh. Hãy kiểm tra định dạng và thử lại.");
          }
          return field + ":" + grant.ticket;
        }));
        for (const result of batch) {
          if (result.status === "rejected") throw result.reason;
          data.append("direct_upload", result.value);
        }
      }
      if (button) button.textContent = "Đang lưu…";
      return data;
    } catch (error) {
      await Promise.allSettled(issued.map(([field, ticket]) => control("discard", field, { ticket })));
      throw error;
    }
  }

  function showUploadError(form, error) {
    let alert = form.previousElementSibling;
    if (!alert?.matches(".flash.error")) {
      alert = document.createElement("div");
      alert.className = "flash error";
      alert.setAttribute("role", "alert");
      form.before(alert);
    }
    alert.textContent = error instanceof UploadError ? error.message :
      "Không kết nối được máy chủ. Ảnh đã chọn vẫn còn, hãy thử lưu lại.";
    alert.scrollIntoView({ block: "center" });
  }

  document.querySelector("[data-settings-form]")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    if (button?.disabled) return;
    const originalLabel = button?.innerHTML;
    if (button) { button.disabled = true; button.textContent = "Đang lưu..."; }
    try {
      const response = await fetch(form.action || location.href, {
        method: "POST", body: await prepareImages(new FormData(form), button), credentials: "same-origin", redirect: "manual",
      });
      if (response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400)) {
        dirty = false;
        location.assign(response.headers.get("Location") || "settings.php");
        return;
      }
      const resultPage = new DOMParser().parseFromString(await response.text(), "text/html");
      const message = resultPage.querySelector(".flash.error")?.textContent?.trim()
        || resultPage.querySelector("main")?.textContent?.trim().replace(/\s+/g, " ").slice(0, 400)
        || `Không lưu được thông tin (HTTP ${response.status}). Vui lòng kiểm tra lại.`;
      let alert = form.previousElementSibling;
      if (!alert?.matches(".flash.error")) {
        alert = document.createElement("div");
        alert.className = "flash error";
        alert.setAttribute("role", "alert");
        form.before(alert);
      }
      alert.textContent = message;
      alert.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (error) {
      showUploadError(form, error);
    } finally {
      if (button) { button.disabled = false; button.innerHTML = originalLabel; }
    }
  });
  document.querySelectorAll("form[data-editor]").forEach((form) => {
    form.addEventListener("input", () => {
      dirty = true;
    });
    form.addEventListener("change", () => {
      dirty = true;
    });
    form.addEventListener("submit", async (event) => {
      if (event.defaultPrevented || form.hasAttribute("data-settings-form")) return;
      const button = form.querySelector('button[type="submit"]');
      if (button?.disabled) { event.preventDefault(); return; }
      const label = button?.innerHTML;
      const upload = directUpload && [...form.querySelectorAll('input[type="file"]')].some(input => input.files.length);
      if (upload) event.preventDefault();
      if (button) {
        button.disabled = true;
        button.textContent = "Đang lưu...";
      }
      if (!upload) { dirty = false; return; }
      try {
        const data = await prepareImages(new FormData(form), button);
        // Native navigation preserves redirects, flash messages and server validation.
        form.addEventListener("formdata", ({formData}) => {
          for (const key of [...formData.keys()]) formData.delete(key);
          for (const [key, val] of data) formData.append(key, val);
        }, { once: true });
        dirty = false;
        HTMLFormElement.prototype.submit.call(form);
      } catch (error) {
        dirty = true;
        if (button) { button.disabled = false; button.innerHTML = label; }
        showUploadError(form, error);
      }
    });
  });
  window.addEventListener("beforeunload", (event) => {
    if (dirty) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
})();
