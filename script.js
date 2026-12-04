// ---------- Données ----------
const CLE = "catalogue-v1";

const PALETTE = ["#e4572e", "#7b4bff", "#00a878", "#f2a100", "#1e88e5", "#e91e8c", "#00a5b5"];

const CATEGORIES_PAR_DEFAUT = [
  { id: "films",       nom: "Films",       icone: "🎬", couleur: "#e4572e", fait: "Vus",    afaire: "À voir" },
  { id: "series",      nom: "Séries",      icone: "📺", couleur: "#7b4bff", fait: "Vues",   afaire: "À voir" },
  { id: "jeux",        nom: "Jeux vidéo",  icone: "🎮", couleur: "#00a878", fait: "Joués",  afaire: "À jouer" },
  { id: "restaurants", nom: "Restaurants", icone: "🍜", couleur: "#f2a100", fait: "Testés", afaire: "À tester" },
  { id: "activites",   nom: "Activités",   icone: "🏔️", couleur: "#1e88e5", fait: "Faites", afaire: "À faire" },
];

// Un élément : { id, categorie, titre, statut: "fait" | "a-faire", note, date }

// Ajoute icône et couleur aux catégories qui n'en ont pas (anciennes sauvegardes, imports)
function normaliser(d) {
  d.categories.forEach((c, i) => {
    const def = CATEGORIES_PAR_DEFAUT.find((x) => x.id === c.id);
    c.icone ??= def?.icone ?? "✨";
    c.couleur ??= def?.couleur ?? PALETTE[i % PALETTE.length];
  });
  return d;
}

function valide(d) {
  return d && Array.isArray(d.categories) && d.categories.length && Array.isArray(d.elements);
}

function charger() {
  try {
    const brut = localStorage.getItem(CLE);
    if (brut) {
      const d = JSON.parse(brut);
      if (valide(d)) return normaliser(d);
    }
  } catch (e) { console.error("Lecture impossible :", e); }
  return { categories: structuredClone(CATEGORIES_PAR_DEFAUT), elements: [] };
}

function sauver() {
  try { localStorage.setItem(CLE, JSON.stringify(etat)); }
  catch (e) { console.error("Sauvegarde impossible :", e); }
}

let etat = charger();
let categorieActive = etat.categories[0].id;
let ongletActif = "fait";
let dernierId = null; // pour l'animation de l'élément qui vient d'être ajouté
let recherche = "";
let tri = "note";

// ---------- Outils ----------
const $ = (sel) => document.querySelector(sel);

function creer(tag, props = {}, ...enfants) {
  const n = document.createElement(tag);
  Object.assign(n, props);
  n.append(...enfants);
  return n;
}

const categorieCourante = () => etat.categories.find((c) => c.id === categorieActive);
const elementsDe = (catId) => etat.elements.filter((e) => e.categorie === catId);

function lireNote(valeur) {
  if (valeur === "" || valeur == null) return null;
  const n = Math.min(10, Math.max(0, Number(valeur)));
  return Number.isNaN(n) ? null : n;
}

// Minuscules et sans accents, pour que « etoile » trouve « Étoile »
const simplifier = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function etoiles(note) {
  const pleines = creer("span", { textContent: "★★★★★" });
  pleines.style.width = `${(note ?? 0) * 10}%`;
  const e = creer("span", { className: "etoiles", title: `${note}/10` }, "★★★★★", pleines);
  return e;
}

// ---------- Affichage ----------
function afficher() {
  const cat = categorieCourante();
  document.documentElement.style.setProperty("--c", cat.couleur);

  // Barre latérale
  $("#categories").replaceChildren(
    ...etat.categories.map((c) => {
      const b = creer("button", { type: "button" },
        creer("span", { className: "pastille", textContent: c.icone }),
        c.nom,
        creer("span", { className: "compte", textContent: String(elementsDe(c.id).length) })
      );
      b.style.setProperty("--cat", c.couleur);
      b.setAttribute("aria-current", c.id === categorieActive);
      b.onclick = () => {
        categorieActive = c.id;
        ongletActif = "fait";
        recherche = "";
        $("#recherche").value = "";
        afficher();
      };
      return b;
    })
  );

  // En-tête et stats
  $("#icone-categorie").textContent = cat.icone;
  $("#titre-categorie").textContent = cat.nom;
  const faits = elementsDe(cat.id).filter((e) => e.statut === "fait");
  const envies = elementsDe(cat.id).length - faits.length;
  const notes = faits.map((e) => e.note).filter((n) => n !== null);
  const puces = [`${faits.length} ${cat.fait.toLowerCase()}`, `${envies} ${cat.afaire.toLowerCase()}`];
  if (notes.length) puces.push(`★ ${(notes.reduce((a, b) => a + b, 0) / notes.length).toFixed(1)} de moyenne`);
  $("#stats").replaceChildren(...puces.map((t) => creer("span", { textContent: t })));

  // Formulaire d'ajout
  const select = $("#statut");
  const valeur = select.value || ongletActif;
  select.replaceChildren(
    creer("option", { value: "fait", textContent: cat.fait }),
    creer("option", { value: "a-faire", textContent: cat.afaire })
  );
  select.value = valeur;
  $("#note").hidden = select.value !== "fait";

  // Onglets
  $("#onglets").replaceChildren(
    ...[["fait", cat.fait], ["a-faire", cat.afaire]].map(([id, nom]) => {
      const b = creer("button", { type: "button", textContent: nom });
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", id === ongletActif);
      b.onclick = () => { ongletActif = id; afficher(); };
      return b;
    })
  );

  afficherListe();
}

// Liste seule : évite de reconstruire la barre de recherche à chaque lettre tapée
function afficherListe() {
  const cat = categorieCourante();
  const q = simplifier(recherche.trim());
  const tris = {
    note: (a, b) => (b.note ?? -1) - (a.note ?? -1) || b.date.localeCompare(a.date),
    date: (a, b) => b.date.localeCompare(a.date),
    titre: (a, b) => a.titre.localeCompare(b.titre, "fr", { sensitivity: "base" }),
  };

  const liste = elementsDe(cat.id)
    .filter((e) => e.statut === ongletActif)
    .filter((e) => !q || simplifier(`${e.titre} ${e.commentaire ?? ""}`).includes(q))
    .sort(tris[tri]);

  const message = q
    ? "Aucun résultat pour cette recherche."
    : "Rien ici pour l'instant. Ajoute ton premier titre ci-dessus !";

  $("#liste").replaceChildren(
    ...(liste.length
      ? liste.map((el) => ligne(el, cat))
      : [creer("li", { className: "vide" },
          creer("span", { className: "emoji", textContent: cat.icone }),
          message)])
  );
}

function ligne(el, cat) {
  const texte = creer("div", { className: "texte" }, creer("span", { className: "titre", textContent: el.titre }));
  if (el.commentaire) texte.append(creer("p", { className: "commentaire", textContent: el.commentaire, title: el.commentaire }));

  const li = creer("li", {},
    creer("span", { className: "pastille-element", textContent: cat.icone }),
    texte
  );
  if (el.id === dernierId) { li.classList.add("nouveau"); dernierId = null; }

  const champNote = creer("input", { type: "number", min: 0, max: 10, step: 0.5, placeholder: "/10" });
  champNote.value = el.note ?? "";
  champNote.setAttribute("aria-label", "Note sur 10");

  if (el.statut === "fait") {
    if (el.note !== null) li.append(etoiles(el.note));
    champNote.onchange = () => { el.note = lireNote(champNote.value); sauver(); afficher(); };
    li.append(champNote);
  } else {
    const valider = creer("button", { type: "button", textContent: "Marquer comme fait" });
    valider.onclick = () => {
      el.statut = "fait";
      el.note = lireNote(champNote.value);
      el.date = new Date().toISOString();
      ongletActif = "fait";
      dernierId = el.id;
      sauver();
      afficher();
    };
    li.append(champNote, valider);
  }

  const suppr = creer("button", { type: "button", className: "supprimer", textContent: "✕", title: "Supprimer" });
  suppr.setAttribute("aria-label", `Supprimer ${el.titre}`);
  suppr.onclick = () => {
    if (!confirm(`Supprimer « ${el.titre} » ?`)) return;
    etat.elements = etat.elements.filter((x) => x.id !== el.id);
    sauver();
    afficher();
  };
  const modif = creer("button", { type: "button", className: "modifier", textContent: "✎", title: "Modifier" });
  modif.setAttribute("aria-label", `Modifier ${el.titre}`);
  modif.onclick = () => ouvrirEdition(el);
  li.append(modif, suppr);
  return li;
}

// ---------- Actions ----------
$("#recherche").oninput = (e) => { recherche = e.target.value; afficherListe(); };
$("#tri").onchange = (e) => { tri = e.target.value; afficherListe(); };

$("#statut").onchange = () => { $("#note").hidden = $("#statut").value !== "fait"; };

$("#form-element").onsubmit = (e) => {
  e.preventDefault();
  const statut = $("#statut").value;
  const id = Date.now() + Math.random().toString(16).slice(2);
  etat.elements.push({
    id,
    categorie: categorieActive,
    titre: $("#titre").value.trim(),
    statut,
    note: statut === "fait" ? lireNote($("#note").value) : null,
    date: new Date().toISOString(),
  });
  ongletActif = statut;
  dernierId = id;
  e.target.reset();
  $("#statut").value = statut;
  sauver();
  afficher();
};

$("#form-categorie").onsubmit = (e) => {
  e.preventDefault();
  const nom = $("#nouvelle-categorie").value.trim();
  if (!nom) return;
  const id = nom.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now();
  etat.categories.push({
    id,
    nom,
    icone: $("#nouvelle-icone").value.trim() || "✨",
    couleur: PALETTE[etat.categories.length % PALETTE.length],
    fait: "Fait",
    afaire: "À faire",
  });
  categorieActive = id;
  ongletActif = "fait";
  e.target.reset();
  sauver();
  afficher();
};

// ---------- Modification d'un élément ----------
let elementEnEdition = null;

// Les noms des statuts (« Vus » / « À voir »…) dépendent de la catégorie choisie
function remplirStatutsEdition(statut) {
  const cat = etat.categories.find((c) => c.id === $("#edit-categorie").value);
  $("#edit-statut").replaceChildren(
    creer("option", { value: "fait", textContent: cat.fait }),
    creer("option", { value: "a-faire", textContent: cat.afaire })
  );
  $("#edit-statut").value = statut;
  $("#edit-note-label").hidden = statut !== "fait";
}

function ouvrirEdition(el) {
  elementEnEdition = el;
  $("#edit-titre").value = el.titre;
  $("#edit-categorie").replaceChildren(
    ...etat.categories.map((c) => creer("option", { value: c.id, textContent: `${c.icone} ${c.nom}` }))
  );
  $("#edit-categorie").value = el.categorie;
  remplirStatutsEdition(el.statut);
  $("#edit-note").value = el.note ?? "";
  $("#edit-commentaire").value = el.commentaire ?? "";
  $("#dialogue").showModal();
  $("#edit-titre").focus();
}

$("#edit-categorie").onchange = () => remplirStatutsEdition($("#edit-statut").value);
$("#edit-statut").onchange = () => { $("#edit-note-label").hidden = $("#edit-statut").value !== "fait"; };
$("#edit-annuler").onclick = () => $("#dialogue").close();

$("#form-edition").onsubmit = (e) => {
  e.preventDefault();
  const el = elementEnEdition;
  const titre = $("#edit-titre").value.trim();
  if (!el || !titre) return;

  const statut = $("#edit-statut").value;
  if (statut === "fait" && el.statut !== "fait") el.date = new Date().toISOString();
  el.titre = titre;
  el.categorie = $("#edit-categorie").value;
  el.statut = statut;
  el.note = statut === "fait" ? lireNote($("#edit-note").value) : null;
  el.commentaire = $("#edit-commentaire").value.trim();

  // On suit l'élément s'il change de catégorie ou de statut
  if (el.categorie !== categorieActive) {
    categorieActive = el.categorie;
    recherche = "";
    $("#recherche").value = "";
  }
  ongletActif = statut;
  dernierId = el.id;
  $("#dialogue").close();
  sauver();
  afficher();
};

// ---------- Sauvegarde / restauration ----------
$("#export").onclick = () => {
  const blob = new Blob([JSON.stringify(etat, null, 2)], { type: "application/json" });
  const lien = creer("a", { href: URL.createObjectURL(blob), download: "catalogue.json" });
  lien.click();
  URL.revokeObjectURL(lien.href);
};

$("#import").onchange = (e) => {
  const fichier = e.target.files[0];
  if (!fichier) return;
  const lecteur = new FileReader();
  lecteur.onload = () => {
    try {
      const d = JSON.parse(lecteur.result);
      if (!valide(d)) throw new Error();
      if (!confirm("Remplacer tes données actuelles par ce fichier ?")) return;
      etat = normaliser(d);
      categorieActive = etat.categories[0].id;
      sauver();
      afficher();
    } catch {
      alert("Fichier invalide : choisis un export de ce catalogue (.json).");
    }
  };
  lecteur.readAsText(fichier);
  e.target.value = "";
};

afficher();
