// Replace this with your API Gateway HTTP API URL.
const API_BASE_URL = "https://hvn44y51bi.execute-api.us-east-1.amazonaws.com";

let currentAlbum = "General";
let photos = [];

const $ = (id) => document.getElementById(id);

document.addEventListener("DOMContentLoaded", async () => {
  $("albumSelect").addEventListener("change", async (e) => {
    currentAlbum = e.target.value;
    await loadPhotos();
  });

  $("fileInput").addEventListener("change", handleUpload);
  $("refreshBtn").addEventListener("click", refresh);
  $("newAlbumBtn").addEventListener("click", () => $("modal").classList.remove("hidden"));
  $("closeModalBtn").addEventListener("click", closeModal);
  $("createAlbumBtn").addEventListener("click", createAlbum);

  await loadAlbums();
});

async function api(path, options = {}) {
  if (API_BASE_URL === "YOUR_API_GATEWAY_URL") {
    throw new Error("Set API_BASE_URL in frontend/app.js first.");
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Request failed: ${response.status}`);
  }

  return data;
}

async function loadAlbums() {
  try {
    const data = await api("/albums");
    const albums = data.albums || ["General"];

    if (!albums.includes("General")) albums.unshift("General");

    $("albumSelect").innerHTML = albums
      .map(album => `<option value="${escapeHtml(album)}">${escapeHtml(album)}</option>`)
      .join("");

    if (!albums.includes(currentAlbum)) currentAlbum = albums[0];

    $("albumSelect").value = currentAlbum;
    await loadPhotos();
  } catch (error) {
    showToast(error.message);
  }
}

async function loadPhotos() {
  try {
    $("galleryTitle").textContent = currentAlbum;
    const data = await api(`/photos?album=${encodeURIComponent(currentAlbum)}`);
    photos = data.photos || [];
    renderGallery();
  } catch (error) {
    showToast(error.message);
  }
}

function renderGallery() {
  $("photoCount").textContent = `${photos.length} photo${photos.length === 1 ? "" : "s"}`;
  $("gallery").innerHTML = "";

  $("emptyState").classList.toggle("hidden", photos.length !== 0);

  photos.forEach(photo => {
    const card = document.createElement("article");
    card.className = "photo-card";

    const img = document.createElement("img");
    img.src = photo.url;
    img.alt = photo.name;
    img.loading = "lazy";

    const info = document.createElement("div");
    info.className = "photo-info";

    const name = document.createElement("p");
    name.className = "photo-name";
    name.title = photo.name;
    name.textContent = photo.name;

    const actions = document.createElement("div");
    actions.className = "photo-actions";

    const download = document.createElement("button");
    download.className = "download-btn";
    download.textContent = "Download";
    download.onclick = () => downloadPhoto(photo.key, photo.name);

    const del = document.createElement("button");
    del.className = "delete-btn";
    del.textContent = "Delete";
    del.onclick = () => deletePhoto(photo.key);

    actions.append(download, del);
    info.append(name, actions);
    card.append(img, info);
    $("gallery").append(card);
  });
}

async function handleUpload(event) {
  const files = [...event.target.files];
  if (!files.length) return;

  $("uploadPanel").classList.remove("hidden");
  $("uploadList").innerHTML = "";
  $("uploadStatus").textContent = `Uploading ${files.length}...`;

  for (const file of files) {
    try {
      await uploadFile(file);
    } catch (error) {
      showToast(`${file.name}: ${error.message}`);
    }
  }

  $("uploadStatus").textContent = "Upload complete";
  event.target.value = "";
  await loadPhotos();
}

async function uploadFile(file) {
  if (!file.type.startsWith("image/")) {
    throw new Error("Only image files are allowed.");
  }

  // 20 MB browser-side limit for this starter project.
  if (file.size > 20 * 1024 * 1024) {
    throw new Error("Maximum file size is 20 MB.");
  }

  const data = await api("/upload-url", {
    method: "POST",
    body: JSON.stringify({
      album: currentAlbum,
      fileName: file.name,
      contentType: file.type
    })
  });

  const uploadResponse = await fetch(data.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type },
    body: file
  });

  if (!uploadResponse.ok) {
    throw new Error("S3 upload failed.");
  }
}

async function downloadPhoto(key, name) {
  try {
    const data = await api(`/download-url?key=${encodeURIComponent(key)}`);
    const link = document.createElement("a");
    link.href = data.downloadUrl;
    link.download = name;
    link.target = "_blank";
    document.body.appendChild(link);
    link.click();
    link.remove();
  } catch (error) {
    showToast(error.message);
  }
}

async function deletePhoto(key) {
  if (!confirm("Delete this photo permanently?")) return;

  try {
    await api(`/photos?key=${encodeURIComponent(key)}`, {
      method: "DELETE"
    });

    showToast("Photo deleted.");
    await loadPhotos();
  } catch (error) {
    showToast(error.message);
  }
}

async function createAlbum() {
  const name = $("albumNameInput").value.trim();

  if (!name) {
    showToast("Enter an album name.");
    return;
  }

  try {
    await api("/albums", {
      method: "POST",
      body: JSON.stringify({ album: name })
    });

    currentAlbum = name;
    $("albumNameInput").value = "";
    closeModal();
    await loadAlbums();
    showToast("Album created.");
  } catch (error) {
    showToast(error.message);
  }
}

async function refresh() {
  await loadAlbums();
  showToast("Gallery refreshed.");
}

function closeModal() {
  $("modal").classList.add("hidden");
}

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 3500);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
