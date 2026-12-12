# Diagnosis and planning

For the selected goal, the engine traverses the prerequisite DAG, removes mastered concepts and chooses the ready stage with the lowest upper-bound mastery estimate. The diagnosis endpoint compares the goal and its direct prerequisite estimates, counts and direct episode references. Insufficient evidence remains visible. This is a hypothesis ranking, not a causal proof.

An import, ownership-verified sync, change of goal or assistance correction re-evaluates the plan. The API stores a new version when its goal, stage list or current focus changes. Version history contains the triggering operation and stage snapshot.

Problem selection filters the finished catalogue by concept weight, excludes solved problems, and chooses candidates in the stretch or growth ranges nearest the target probability. Each card shows rating, probability, bucket and a historical median solve-time estimate when three comparable timings exist. An empty eligible pool is reported explicitly.
