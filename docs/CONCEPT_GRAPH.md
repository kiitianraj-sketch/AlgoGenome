# Concept graph

The 88-node seed lives in packages/engine/src/concepts.json. Each node has a unique ID, core difficulty, category, platform tags and direct prerequisite IDs. Database bootstrap inserts the seed and its edges. Existing installations retain edits.

A database operator can grant a known user's settings.role the value admin. The application does not grant this role at registration. Signed-in administrators can edit /admin. Saves validate prerequisite IDs and reject cycles within a transaction. The authenticated model and catalogue scorer read the persisted graph. The synthetic benchmark and demo use their immutable seed graph for reproducibility.

Tag-derived Q weights combine matching tags with Gaussian rating closeness. The implementation keeps up to four concepts after pruning and renormalization. A broad tag is an ambiguous proxy for the reasoning a problem actually requires.
