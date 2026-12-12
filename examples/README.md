# Examples

## `survey.csv`

**Synthetic** demo data (120 rows) generated with a fixed random seed. It is not from real respondents. Use it to try the full pipeline and in the demo video.

| Column | Meaning |
|---|---|
| `respondent_id` | `R001` … `R120` |
| `gender` | `Perempuan` / `Laki-laki` |
| `faculty` | One of six Indonesian university faculties |
| `screen_time` | Total screen time, hours per day |
| `social_media_hours` | Social media use, hours per day (part of `screen_time`) |
| `sleep_hours` | Sleep, hours per night (3 values are intentionally missing) |
| `gpa` | Grade point average (IPK), 0–4 scale |

The data was generated so that more social media use goes with less sleep and a lower GPA, which gives the Analyst something to find.
