 The Film Shelf — TMDB Movie Tracker

A responsive movie tracker that uses The Movie Database (TMDB) API to load popular movies and search the movie catalogue.

1. API research

TMDB API requests use an endpoint URL and an authentication method. This project uses a TMDB API key (v3 auth) as the `api_key` query parameter.

 Popular Movies endpoint

**Endpoint URL**

```text
https://api.themoviedb.org/3/movie/popular
```

**Example request**

```text
https://api.themoviedb.org/3/movie/popular?api_key=YOUR_TMDB_API_KEY&language=en-US&page=1
```

**Example response structure (shortened)**

```json
{
  "page": 1,
  "results": [
    {
      "id": 550,
      "title": "Example Movie",
      "overview": "A short movie description.",
      "poster_path": "/example-poster.jpg",
      "release_date": "2024-01-15",
      "vote_average": 7.8
    }
  ],
  "total_pages": 500,
  "total_results": 10000
}
```

The movie array is in `results`. Each item in this array represents one movie.

 Search Movies endpoint

**Endpoint URL**

```text
https://api.themoviedb.org/3/search/movie?query=YOUR_SEARCH_QUERY
```

**Example request**

```text
https://api.themoviedb.org/3/search/movie?api_key=YOUR_TMDB_API_KEY&query=Inception&include_adult=false&language=en-US&page=1
```

**Example response structure (shortened)**

```json
{
  "page": 1,
  "results": [
    {
      "id": 27205,
      "title": "Inception",
      "overview": "A thief who steals corporate secrets...",
      "poster_path": "/example-poster.jpg",
      "release_date": "2010-07-16",
      "vote_average": 8.4
    }
  ],
  "total_pages": 1,
  "total_results": 1
}
```

The search movie array is also in `results`. Both endpoints return a similar response structure, so the same cleaning function can process both.

 2. Application movie object structure

The application uses this structure for every movie:

```javascript
{
  id: 27205,
  title: "Inception",
  year: 2010,
  date: "2010-07-16",
  genre: "TMDB movie",
  rating: 8.4,
  runtime: null,
  actors: "",
  poster: "https://image.tmdb.org/t/p/w500/example-poster.jpg",
  link: "https://www.themoviedb.org/movie/27205",
  review: "A thief who steals corporate secrets...",
  watched: false,
  watchedDate: "",
  favorite: false
}
```

Some properties (`runtime` and `actors`) are set to empty values because these two endpoints do not provide runtime or cast information. The project does not invent those values.

 3. Data transformation

The `cleanMovieData(apiMovie)` function converts each TMDB result into the application's movie object structure.

**Example transformation**

```javascript
const apiMovie = {
  id: 27205,
  title: "Inception",
  overview: "A thief who steals corporate secrets...",
  poster_path: "/example-poster.jpg",
  release_date: "2010-07-16",
  vote_average: 8.4
};

const movie = cleanMovieData(apiMovie);
```

**Important mappings**

| TMDB property | Application property | Transformation |
| --- | --- | --- |
| `id` | `id` | Keep the movie ID as a number. |
| `title` | `title` | Use the title, or original title as a fallback. |
| `release_date` | `date` | Keep the ISO date string. |
| `release_date` | `year` | Take the first four characters and convert them to a number. |
| `vote_average` | `rating` | Round to one decimal place. |
| `poster_path` | `poster` | Add the TMDB image base URL and `w500` size. |
| `overview` | `review` | Use the movie overview as the card description. |
| — | `runtime`, `actors` | Use `null` and an empty string because these endpoints do not provide those details. |
| — | `watched`, `favorite` | Set both to `false` for a newly retrieved movie. |

**Explanation:** The API returns property names and formats that are not exactly the same as the application's movie object. `cleanMovieData` maps the API properties to the application's names, converts the release year and rating, and creates a complete poster URL. Both Popular Movies and Search Movies use this same function.

## 4. Code organization

The project separates the responsibilities:

- `requestTMDB()` builds the request, sends it, checks `response.ok`, and parses JSON.
- `fetchPopularMovies()` requests `/movie/popular`, reads `data.results`, cleans the results, and displays them.
- `searchMovies()` requests `/search/movie` with the user's search term, reads `data.results`, cleans the results, and displays them.
- `cleanMovieData()` transforms one API movie into the application's object structure.
- `displayCards(movieArray)` only creates and returns the HTML string for movie cards. It does not fetch data or clean data.
- `showMovies(movieArray)` places the returned HTML on the page and updates the empty state.

 5. Setup and run

1. Create a free account at [TMDB](https://www.themoviedb.org/).
2. Open your TMDB account settings and request an API key.
3. Download or extract the project ZIP.
4. Open `script.js` and go to **line 8**. Replace the text `ZALA, ADD YOUR API KEY HERE` (keep the quotation marks) with your TMDB API key (v3 auth). For example: `const TMDB_API_KEY = "your_actual_api_key_here";`.
5. Open `index.html` in a browser. If the browser blocks API requests from a local file, run the folder with a local development server (for example, VS Code Live Server).
6. The app loads popular movies. Enter a movie title and select **Search movies** to search. You can also enter a key in the website's API key field and select **Save API key**.
7. Select **Popular movies** to return to the popular list.

 6. Error handling

The application checks `response.ok` before parsing the JSON response. It displays a clear message for an invalid API key (401), a missing endpoint (404), server errors (5xx), empty search results, and other unsuccessful requests.

7. API key security

For this classroom project, we can place the key in the `TMDB_API_KEY` constant near the top of `script.js` or enter it in the website field. A key written in front-end JavaScript can be seen by anyone who can access the source code. Do not publish a real key in a public GitHub repository. A production application should keep credentials on a backend server.

8. Files

- `index.html` — page structure and form controls.
- `style.css` — responsive layout and visual styling.
- `script.js` — TMDB requests, data transformation, movie cards, and tracker interactions.
- `README.md` — endpoint research, response structures, object structure, and transformation notes.
