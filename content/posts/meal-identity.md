+++
title = "Why a recipe needs two IDs on a calendar"
date = 2026-12-16T09:15:00Z
description = "A small example of how a meal planner distinguishes a recipe from an entry on the calendar."
categories = ["Engineering"]
tags = ["Go", "Data modelling"]
+++

Put the same soup on Tuesday and Friday. Now drag Tuesday’s soup to Wednesday. A request containing only the recipe ID and the new date leaves the server guessing which serving to move.

[Meal Planner]({{< relref "/projects/meal-planner" >}}) carries two identifiers through the form.

| Entry | Recipe ID | Meal ID |
| --- | --- | --- |
| Tuesday | 7 | 41 |
| Friday | 7 | 42 |

In this example, the move changes the date on meal 41. Editing recipe 7 is a different operation that affects what both meals refer to.

The interesting moment is the first save. A new calendar entry has no database ID yet. The [Go handler](https://github.com/R-Mckenzie/meal-planner/blob/ce1d981/internal/services/meals.go) accepts `-1` for that case and renders the assigned ID back into the response. That round trip gives the next edit a specific row to target.
