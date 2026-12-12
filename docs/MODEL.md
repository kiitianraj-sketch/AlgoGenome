# Imported history model

The engine sorts deduplicated submissions, splits unsuccessful returns after 30 days, and ends an episode at its first accepted submission. A failed episode remains open until 14 inactive days have passed. Open episodes do not update skill.

Each matching concept receives the Gaussian rating-closeness weight with scale 300. The engine normalizes, prunes and retains up to four concepts. Unrated problems use tags and weighted core difficulty. Problems with no mapped tag remain in the history and do not move skill.

Skill starts at 1000 with uncertainty 350. The weighted soft minimum uses temperature 150. The logistic rating scale is 400. Evidence weights are 1 for contest or virtual solves, 0.8 for practice, 0.6 for upsolve, 0.4 for hinted solves and 0.5 for editorial solves. An editorial counts as an independent failure. A contest abandonment has weight 1 and other abandonments have weight 0.8. The update uses gradient shares and a base learning rate of 80 scaled by uncertainty. Variance grows by 100 per inactive day up to its initial value and has a standard deviation floor of 40.

Each concept shows an estimate and a one-standard-deviation skill band transformed to solve probability. Mastery requires a lower bound of 70% and three independent qualifying solves. Weak requires an upper bound under 40% and at least three resolved episodes. Unknown reflects sparse or uncertain evidence. The path engine orders prerequisites before their dependents and prioritises the eligible prerequisite with the lowest upper estimate. The demo dashboard is a separate simplified replay.
