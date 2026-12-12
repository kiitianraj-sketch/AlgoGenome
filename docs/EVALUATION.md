# Synthetic model lab

Run npm run prereq -- model validate --n 200 --steps 150 --seed 7 to regenerate the JSON and HTML report. The four-topic simulation injects a gap in either binary search or one-dimensional DP. Each learner receives 100 chronological synthetic practice items. The fit uses the first 80. Predictions for the remaining 20 use the frozen fit. The baseline predictors are rating gap, training-only global Elo and smoothed success by synthetic topic. The fitted data are generated independently of personal user records.

Each policy receives the same learner and paired random draws. The report measures change in effective LIS skill, wasted attempts below 20% true success probability, and a learner-level paired bootstrap interval over 500 resamples. The prerequisite policy uses a simplified four-topic decision rule. The simulated learner distribution and training dynamics are assumptions. These numbers do not measure actual changes in human learning.
