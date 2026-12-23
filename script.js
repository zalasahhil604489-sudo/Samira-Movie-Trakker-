"use strict";

// TMDB configuration and application state.
const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const TMDB_IMAGE_BASE_URL = "https://image.tmdb.org/t/p/w500";
const STORAGE_KEY = "the-film-shelf-movies-v2";
const TMDB_API_KEY = "b87e078fdc8e51b5cc4550054190d1db"; // Replace only this sentence with your real TMDB API key.

let movies = loadMovies();
let displayedMovies = [];
let currentView = "all";
let currentSource = "popular";

const grid = document.getElementById("movieGrid");
const form = document.getElementById("movieForm");
const dialog = document.getElementById("movieDialog");
const searchForm = document.getElementById("searchForm");
const searchInput = document.getElementById("searchInput");
const filterSelect = document.getElementById("filterSelect");
const sortSelect = document.getElementById("sortSelect");
const message = document.getElementById("message");

// Read the API key entered in the clearly marked constant at the top of this file.
function getApiKey() {
  return TMDB_API_KEY.trim();
}

// Read the user's personal collection safely.
function loadMovies() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (error) {
    console.warn("Saved collection could not be loaded.", error);
  }
  return [];
}

// Save the personal collection.
function saveMovies() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(movies));
  } catch (error) {
    alert("Your browser could not save the collection. You can still use the tracker for this session.");
  }
}

// Escape text before placing it inside HTML.
function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

// Allow only safe HTTP and HTTPS links.
function safeURL(value) {
  if (!value) return "";
  try {
    const url = new URL(String(value), document.baseURI);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch (error) {
    return "";
  }
}

// Convert one TMDB movie result into the application's consistent movie object.
function cleanMovieData(apiMovie) {
  const releaseDate = apiMovie.release_date || "";
  const year = releaseDate ? Number(releaseDate.slice(0, 4)) : null;

  return {
    id: Number(apiMovie.id),
    title: apiMovie.title || apiMovie.original_title || "Untitled movie",
    year: year,
    date: releaseDate,
    genre: "TMDB movie",
    rating: Number.isFinite(Number(apiMovie.vote_average))
      ? Number(apiMovie.vote_average.toFixed(1))
      : null,
    runtime: null,
    actors: "",
    poster: apiMovie.poster_path
      ? `${TMDB_IMAGE_BASE_URL}${apiMovie.poster_path}`
      : "",
    link: `https://www.themoviedb.org/movie/${encodeURIComponent(apiMovie.id)}`,
    review: apiMovie.overview || "",
    watched: false,
    watchedDate: "",
    favorite: false
  };
}

// Make an API request and verify the HTTP response before reading JSON.
async function requestTMDB(endpoint, query = {}) {
  const apiKey = getApiKey();
  if (!apiKey || apiKey === "ZALA, ADD YOUR TMDB API KEY HERE") {
    throw new Error("Add your TMDB API key at the top of script.js, then reload the page.");
  }

  const url = new URL(`${TMDB_BASE_URL}${endpoint}`);
  url.searchParams.set("api_key", apiKey);

  Object.entries(query).forEach(([key, value]) => {
    url.searchParams.set(key, value);
  });

  const response = await fetch(url);

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("401 Unauthorized: the API key is missing or invalid. Check your TMDB API key.");
    }
    if (response.status === 404) {
      throw new Error("404 Not Found: the requested TMDB endpoint could not be found.");
    }
    if (response.status >= 500) {
      throw new Error(`TMDB server error (${response.status}). Please try again later.`);
    }
    throw new Error(`TMDB request failed with status ${response.status}.`);
  }

  return await response.json();
}

// Add API results to the local collection while preserving each movie's saved status.
function mergeAPIResults(apiResults) {
  const cleanedMovies = apiResults.map(cleanMovieData);

  cleanedMovies.forEach(apiMovie => {
    const savedIndex = movies.findIndex(savedMovie => String(savedMovie.id) === String(apiMovie.id));

    if (savedIndex === -1) {
      movies.push(apiMovie);
    } else {
      const savedMovie = movies[savedIndex];
      movies[savedIndex] = {
        ...apiMovie,
        watched: Boolean(savedMovie.watched),
        watchedDate: savedMovie.watchedDate || "",
        favorite: Boolean(savedMovie.favorite),
        review: savedMovie.review || apiMovie.review
      };
    }
  });

  saveMovies();
  updateStats();

  return cleanedMovies.map(apiMovie => {
    const savedMovie = movies.find(item => String(item.id) === String(apiMovie.id));
    return savedMovie ? { ...apiMovie, watched: savedMovie.watched, favorite: savedMovie.favorite } : apiMovie;
  });
}

// Fetch popular movies from the TMDB Popular Movies endpoint.
async function fetchPopularMovies() {
  setLoading(true, "Loading popular movies from TMDB…");

  try {
    const data = await requestTMDB("/movie/popular", {
      language: "en-US",
      page: "1"
    });

    if (!Array.isArray(data.results)) {
      throw new Error("The popular movies response did not contain a results array.");
    }

    displayedMovies = mergeAPIResults(data.results);
    currentSource = "popular";
    currentView = "all";
    filterSelect.value = "all";
    updateNavigation();
    showMovies(displayedMovies);
    setMessage(`Showing ${displayedMovies.length} popular movies from TMDB.`);
  } catch (error) {
    showError(error);
  } finally {
    setLoading(false);
  }
}

// Search the TMDB catalogue using the term entered by the user.
async function searchMovies(searchTerm) {
  const query = searchTerm.trim();

  if (!query) {
    setMessage("Please enter a movie title to search.");
    searchInput.focus();
    return;
  }

  setLoading(true, `Searching TMDB for “${query}”…`);

  try {
    const data = await requestTMDB("/search/movie", {
      query: query,
      include_adult: "false",
      language: "en-US",
      page: "1"
    });

    if (!Array.isArray(data.results)) {
      throw new Error("The search response did not contain a results array.");
    }

    displayedMovies = mergeAPIResults(data.results);
    currentSource = "search";
    currentView = "all";
    filterSelect.value = "all";
    updateNavigation();
    showMovies(displayedMovies);

    if (displayedMovies.length === 0) {
      setMessage(`No movies found for “${query}”. Try another title.`);
    } else {
      setMessage(`Found ${displayedMovies.length} result(s) for “${query}”.`);
    }
  } catch (error) {
    showError(error);
  } finally {
    setLoading(false);
  }
}

// Generate and return HTML only. This function does not fetch or clean data.
function displayCards(movieArray) {
  return movieArray.map(movie => {
    const poster = safeURL(movie.poster);
    const movieLink = safeURL(movie.link);
    const rating = movie.rating === null || movie.rating === ""
      ? "Not rated"
      : `★ ${escapeHTML(movie.rating)}`;

    return `
      <article class="movie-card">
        <div class="poster-wrap">
          ${poster
            ? `<img class="poster" src="${escapeHTML(poster)}" alt="${escapeHTML(movie.title)} poster" loading="lazy">`
            : `<div class="poster-placeholder">${escapeHTML((movie.title || "M").charAt(0).toUpperCase())}</div>`}
          <span class="status">${movie.watched ? "WATCHED" : "TO WATCH"}</span>
          <button
            type="button"
            class="heart ${movie.favorite ? "on" : ""}"
            data-action="favorite"
            data-id="${escapeHTML(movie.id)}"
            aria-label="${movie.favorite ? "Remove favorite" : "Add favorite"}"
          >${movie.favorite ? "♥" : "♡"}</button>
        </div>
        <div class="movie-info">
          <div class="title-line">
            <h3 class="movie-title">${escapeHTML(movie.title)}</h3>
            <span class="rating">${rating}</span>
          </div>
          <p class="movie-meta">
            ${escapeHTML(movie.genre || "Genre not entered")} · ${escapeHTML(movie.year || "Year unknown")}
            <br>Released ${escapeHTML(dateLabel(movie.date))}
          </p>
          ${movie.review ? `<p class="movie-note">${escapeHTML(movie.review)}</p>` : ""}
          <div class="card-actions">
            <button type="button" class="small-button" data-action="watched" data-id="${escapeHTML(movie.id)}">
              ${movie.watched ? "Move to To Watch" : "Mark Watched"}
            </button>
            <button type="button" class="small-button remove" data-action="remove" data-id="${escapeHTML(movie.id)}">Remove</button>
          </div>
          ${movieLink
            ? `<a class="movie-link" href="${escapeHTML(movieLink)}" target="_blank" rel="noopener noreferrer">Movie details ↗</a>`
            : ""}
        </div>
      </article>
    `;
  }).join("");
}

// Display HTML returned by displayCards and update the empty state.
function showMovies(movieArray) {
  grid.innerHTML = displayCards(movieArray);
  const isEmpty = movieArray.length === 0;

  grid.classList.toggle("hidden", isEmpty);
  document.getElementById("emptyState").classList.toggle("hidden", !isEmpty);
  document.getElementById("resultCount").textContent =
    `${movieArray.length} ${movieArray.length === 1 ? "film" : "films"}`;

  grid.querySelectorAll(".poster").forEach(image => {
    image.addEventListener("error", () => {
      const fallback = document.createElement("div");
      fallback.className = "poster-placeholder";
      fallback.textContent = (image.alt || "M").charAt(0).toUpperCase();
      image.replaceWith(fallback);
    }, { once: true });
  });
}

// Format an ISO release date for the movie cards.
function dateLabel(value) {
  if (!value) return "Not entered";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? "Not entered"
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function setMessage(text) {
  message.textContent = text;
}

function setLoading(isLoading, text = "") {
  document.getElementById("popularButton").disabled = isLoading;
  document.querySelector(".search-button").disabled = isLoading;
  if (text) setMessage(text);
}

function showError(error) {
  console.error("TMDB error:", error);
  setMessage(error.message || "Something went wrong. Please try again.");
}

// Show collection totals based on the saved personal collection.
function updateStats() {
  document.getElementById("totalCount").textContent = movies.length;
  document.getElementById("watchedCount").textContent = movies.filter(movie => movie.watched).length;
  document.getElementById("queueCount").textContent = movies.filter(movie => !movie.watched).length;
  document.getElementById("favoriteCount").textContent = movies.filter(movie => movie.favorite).length;
}

// Render the personal collection when a collection tab is selected.
function showCollection(view) {
  currentSource = "collection";
  currentView = view;
  const filteredMovies = movies.filter(movie => {
    if (view === "watched") return movie.watched;
    if (view === "watchlist") return !movie.watched;
    if (view === "favorites") return movie.favorite;
    return true;
  });

  const query = searchInput.value.trim().toLowerCase();
  let result = filteredMovies.filter(movie =>
    [movie.title, movie.genre, movie.year, movie.actors].join(" ").toLowerCase().includes(query)
  );

  if (sortSelect.value === "title") {
    result.sort((a, b) => a.title.localeCompare(b.title));
  } else if (sortSelect.value === "rating") {
    result.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
  } else if (sortSelect.value === "year") {
    result.sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
  }

  document.getElementById("viewTitle").textContent = ({
    all: "My collection",
    watched: "Watched films",
    watchlist: "Films to watch",
    favorites: "Favorite films"
  })[view];

  updateNavigation();
  showMovies(result);
  setMessage("Showing your saved personal collection.");
}

function updateNavigation() {
  document.querySelectorAll(".nav").forEach(button => {
    button.classList.toggle("active", button.dataset.view === currentView);
  });
  if (currentSource !== "collection") {
    document.getElementById("viewTitle").textContent =
      currentSource === "search" ? "Search results" : "Popular movies";
  }
}

function addMovie(data) {
  const title = String(data.get("title") || "").trim();
  const ratingRaw = data.get("rating");
  const runtimeRaw = data.get("runtime");
  const date = data.get("date") || "";
  const yearRaw = data.get("year");
  const rating = ratingRaw === "" ? null : Number(ratingRaw);
  const runtime = runtimeRaw === "" ? null : Number(runtimeRaw);

  if (!title) {
    alert("Please enter a movie title.");
    return;
  }
  if (rating !== null && (!Number.isFinite(rating) || rating < 0 || rating > 10)) {
    alert("Rating must be between 0 and 10.");
    return;
  }
  if (runtime !== null && (!Number.isFinite(runtime) || runtime < 1)) {
    alert("Runtime must be a positive number.");
    return;
  }

  movies.unshift({
    id: Date.now(),
    title: title,
    year: yearRaw ? Number(yearRaw) : (date ? Number(date.slice(0, 4)) : null),
    date: date,
    genre: String(data.get("genre") || "").trim(),
    rating: rating,
    runtime: runtime,
    actors: String(data.get("actors") || "").trim(),
    poster: safeURL(data.get("poster")),
    link: safeURL(data.get("link")),
    review: String(data.get("review") || "").trim(),
    watched: data.get("watched") === "on",
    watchedDate: "",
    favorite: false
  });

  saveMovies();
  updateStats();
  form.reset();
  dialog.close();
  searchInput.value = "";
  showCollection("all");
}

function toggleWatched(id) {
  const movie = movies.find(item => String(item.id) === String(id));
  if (!movie) return;

  movie.watched = !movie.watched;
  movie.watchedDate = movie.watched
    ? (movie.watchedDate || new Date().toISOString().slice(0, 10))
    : "";

  saveMovies();
  updateStats();
  showCollection(currentView);
}

function toggleFavorite(id) {
  const movie = movies.find(item => String(item.id) === String(id));
  if (!movie) return;

  movie.favorite = !movie.favorite;
  saveMovies();
  updateStats();
  showCollection(currentView);
}

function handleCardAction(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const action = button.dataset.action;
  const id = button.dataset.id;

  if (action === "watched") toggleWatched(id);
  if (action === "favorite") toggleFavorite(id);

  if (action === "remove") {
    const movie = movies.find(item => String(item.id) === String(id));
    if (movie && confirm(`Remove "${movie.title}" from your collection?`)) {
      movies = movies.filter(item => String(item.id) !== String(id));
      saveMovies();
      updateStats();
      showCollection(currentView);
    }
  }
}

// Search submission calls the Search Movies endpoint.
searchForm.addEventListener("submit", async event => {
  event.preventDefault();
  await searchMovies(searchInput.value);
});

// Popular button calls the Popular Movies endpoint again.
document.getElementById("popularButton").addEventListener("click", fetchPopularMovies);

// Collection navigation.
document.querySelectorAll(".nav").forEach(button => {
  button.addEventListener("click", () => showCollection(button.dataset.view));
});

// Card actions.
grid.addEventListener("click", handleCardAction);

// Add movie dialog and form.
function openDialog() {
  dialog.showModal();
}
document.getElementById("addOpen").addEventListener("click", openDialog);
document.getElementById("emptyAdd").addEventListener("click", openDialog);
document.getElementById("closeDialog").addEventListener("click", () => dialog.close());
form.addEventListener("submit", event => {
  event.preventDefault();
  addMovie(new FormData(form));
});

// Theme toggle.
function setTheme(light, persist = true) {
  document.body.classList.toggle("light", Boolean(light));
  const toggle = document.getElementById("themeToggle");
  toggle.textContent = light ? "☾ Dark mode" : "☼ Light mode";
  toggle.setAttribute("aria-pressed", String(Boolean(light)));
  if (persist) {
    localStorage.setItem(`${STORAGE_KEY}-theme`, light ? "light" : "dark");
  }
}

function initTheme() {
  const savedTheme = localStorage.getItem(`${STORAGE_KEY}-theme`) || "dark";
  setTheme(savedTheme === "light", false);
}

document.getElementById("themeToggle").addEventListener("click", () => {
  const isLight = document.body.classList.contains("light");
  setTheme(!isLight);
});

// Filter personal collection.
filterSelect.addEventListener("change", () => showCollection(filterSelect.value));
searchInput.addEventListener("input", () => {
  if (currentSource === "collection") showCollection(currentView);
});
sortSelect.addEventListener("change", () => {
  if (currentSource === "collection") showCollection(currentView);
});

initTheme();
updateStats();

// Load popular movies automatically when a real API key has been added above.
if (getApiKey() && getApiKey() !== "ZALA, ADD YOUR TMDB API KEY HERE") {
  fetchPopularMovies();
} else {
  setMessage("Add your TMDB API key at the top of script.js to load real movie data.");
  showMovies([]);
}
