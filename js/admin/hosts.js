
import {
  collection,
  getDocs
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

export function initializeHostManagement({ db, auth }) {
  const hostsTab = document.getElementById("hosts-tab");
  const hostsSection = document.getElementById("hosts-section");
  const reviewSection = document.getElementById("review-section");
  const manageSection = document.getElementById("manage-section");

  const searchInput = document.getElementById("host-management-search");
  const missingCheckbox = document.getElementById("missing-host-images");
  const hostList = document.getElementById("host-management-list");

  let hosts = [];

  function renderHosts() {
    const query = searchInput.value.trim().toLowerCase();

    const filtered = hosts.filter(host => {
      const names = [host.name, ...(host.aliases || [])];
      const matches = names.some(name =>
        name.toLowerCase().includes(query)
      );

      const hasImage = Boolean(host.storagePath || host.image);

      return matches &&
        (!missingCheckbox.checked || !hasImage);
    });

    hostList.replaceChildren();

    if (!filtered.length) {
      hostList.textContent = "No matching hosts.";
      return;
    }

    for (const host of filtered) {
      const card = document.createElement("div");
      card.className = "card";

      const name = document.createElement("h3");
      name.textContent = host.name;

      const status = document.createElement("p");
      status.textContent = host.storagePath || host.image
        ? "Image saved"
        : "Image missing";

      const aliases = document.createElement("p");
      aliases.textContent = host.aliases?.length
        ? `Aliases: ${host.aliases.join(", ")}`
        : "No aliases";

      card.append(name, status, aliases);
      hostList.appendChild(card);
    }
  }

  async function loadHosts() {
    hostList.textContent = "Loading hosts...";

    try {
      if (!auth.currentUser) {
        throw new Error("Please sign in.");
      }

      const snapshot = await getDocs(collection(db, "hosts"));

      hosts = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      }));

      hosts.sort((a, b) =>
        (a.name || "").localeCompare(b.name || "")
      );

      renderHosts();
    } catch (error) {
      console.error("Host loading error:", error);
      hostList.textContent = "Unable to load hosts: " + error.message;
    }
  }

  hostsTab.addEventListener("click", async () => {
    reviewSection.classList.add("hidden");
    manageSection.classList.add("hidden");
    hostsSection.classList.remove("hidden");

    await loadHosts();
  });

  searchInput.addEventListener("input", renderHosts);
  missingCheckbox.addEventListener("change", renderHosts);

  return { loadHosts, hostsSection };
}