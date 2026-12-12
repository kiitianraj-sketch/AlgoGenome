# Comparison

The build brief describes rating-gap recommenders, tag analytics, curated ladders and profile trackers. Third-party products have not been independently feature-audited in this implementation. The reproducible comparison is against implemented predictors rather than claims about another product's internals.

| Capability                              | Rating-gap baseline     | Prereq implementation |
| --------------------------------------- | ----------------------- | --------------------- |
| Difficulty-based prediction             | Yes                     | Yes                   |
| Multi-concept bottleneck                | No                      | Yes                   |
| Prerequisite hypothesis and uncertainty | No                      | Yes                   |
| Path revision after new outcomes        | No                      | Yes                   |
| Private sheets, notes and hidden tags   | Outside predictor scope | Yes                   |

On synthetic run synthetic-s7-n200-t150-v1, Prereq's pooled holdout AUC is 0.891. The rating-gap baseline has 0.871, smoothed tag rates have 0.883 and global Elo has 0.870. The model lab displays all metrics and the observation counts. No comparison on consented real handles has been established.
