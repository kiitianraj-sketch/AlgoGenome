# Responsible training

The catalogue only serves finished contest problems. Unknown phases fail closed. Verified handle sync retrieves contest phases, withholds non-finished data and pauses analysis for known active contestants. Stale verified-handle state also pauses analysis until a fresh sync succeeds. Generic imports use the timestamps and phase supplied by their owner.

The dashboard, path history, recommendations, sheets and upsolve views withhold analysis while locked. The application provides aggregate skill estimates, practice choices and independent practice notes. Editorial-assisted outcomes count as independent failures. Registering an account requires accepting the training-only attestation.

The server-side selector omits tags and concept IDs for unrevealed, unsolved problem cards. Solved status comes from recorded submissions. File-supplied Codeforces records are stored under import-codeforces so they cannot masquerade as API-verified solves.
