# Matching and priority

Media kind, season number, title, conflicting external identifiers and release year (outside a one-year tolerance) are rejection gates. Exact TMDB, IMDb or TVDB identifiers help identity, but a title match is still required. The one-year tolerance covers common release-date differences and should be reviewed for regional editions. Missing identifiers cannot yield automatic application.

Weighted score: identity 35%, physical format 20%, authenticity 15%, resolution 10%, language 10%, completeness 5%, region and edition 5%. `scoreCandidate` defaults to automatic application at 0.82 only with a matching external identifier, review at 0.55 and rejection below that. Thresholds are configurable. Candidate review rows persist in SQLite.

Priority: pinned artwork; verified retail full wrap; unverified retail full wrap; community full wrap; individual pieces; generated fallback. A Jellyfin poster in a basic case is the final visual fallback in the future client. The engine never changes a pinned choice automatically. `verified_retail` must be assigned only with independent provenance evidence; resolution and a provider label alone do not prove it.
