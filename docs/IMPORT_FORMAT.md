# Import practice submissions

In My workspace, choose History import. Download the synthetic CSV example or upload a CSV or JSON array. The importer validates the full file before writing. A rejected row leaves the account unchanged.

| Column           | Format                                                                                 |
| ---------------- | -------------------------------------------------------------------------------------- |
| platform         | Lowercase identifier, such as synthetic or codeforces.                                 |
| problem_key      | Platform-local identifier.                                                             |
| problem_rating   | Integer from 0 to 6000, or null (empty in CSV).                                        |
| tags             | JSON string array, or pipe-separated strings in CSV.                                   |
| submitted_at     | ISO timestamp with UTC offset.                                                         |
| verdict          | AC, WA, TLE, MLE, RE, CE or OTHER.                                                     |
| participant_type | contest, virtual or practice.                                                          |
| Optional         | submission_id, contest_id, contest_end_at, contest_phase, relative_time_s, assistance. |

A contest without a confirmed finish is quarantined. A contestant in an unfinished or unknown contest locks analysis. For an unaffiliated archive practice problem, omit contest fields. Use solo, hint, editorial or unknown for assistance. User uploads are self-supplied records. Ownership verification is required for data retrieved from Codeforces.

The limit is 10 MiB and 50,000 rows per import. Submission IDs identify repeated imports. Without an ID, the platform, problem key, timestamp, verdict and context identify a submission. Upload genuine timestamps to preserve distinct retries. Practice solve time starts with the first recorded submission and can underestimate time spent.
