# Contract: `notWeighed` in the Optimizer's result

The `result` event of `/api/optimal` and `/api/run/optimize`, and `SpendingOptimizer.Optimize`'s `SpendOptimum`, add:

```json
"notWeighed": [
  { "age": 62, "startDate": "2031-07-07", "monthlyBenefit": 2750 },
  { "age": 63, "startDate": "2032-07-07", "monthlyBenefit": 2946.67 }
]
```

- **Which ages:** the claiming ages (birthdays 62–70) that weren't searched because they fall before both the job's end date and 67. They are listed in age order.
- **No job:** the list is empty.
- **`claimingAges`:** now lists only the ages searched, and `recommended` is one of them. Ages 67–70 are always searched.
- **Steps:** `start.totalSteps` and the `progress` events count only the ages searched. For example, with a job ending at 64 and no purchases, 6 or 7 steps instead of 9.
- **Free teaser:** the `teaser` event is unchanged in shape. Its range comes from the ages searched.

`POST /api/run/optimize-social-security`'s answer:
- `byAge` lists only the ages weighed, and `best` is one of them;
- `current`, the entered claim, is still measured whatever its age.
