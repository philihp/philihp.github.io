---
title: "Shuffle a Survey, Then Put the Answers Back in Order"
date: 2026-12-31
tags:
  - sort-unwind
  - pcg
  - javascript
  - ramda
  - random
author: Philihp Busby
---

The order of the questions in a survey changes the answers. A question can influence the questions that come after it, and people get tired near the end. A common solution is to give each person the questions in a different order. The effect of the order does not go away, but it no longer falls on the same questions each time.

Then the answers come back in that different order. Before you can compare two people, you must put the answers of each person back in the original order.

I wrote two small packages that do this together. [sort-unwind](https://github.com/philihp/sort-unwind) sorts an array and also returns the data that undoes the sort. [pcg](https://github.com/philihp/pcg) makes random numbers that you can make again from the same seed.

```bash
npm install sort-unwind pcg ramda
```

## A Shuffle Is a Sort

Give each question a random number, then sort the questions by those numbers. The result is a shuffle.

`unwind` takes the numbers (the ranks) and the values. It returns the sorted values and a second array, which I call the tenet.

```js
import { unwind } from 'sort-unwind'

const questions = [
  'I like my work.',
  'I have the tools that I need.',
  'My team listens to me.',
  'I know what my goals are.',
  'I have time to do good work.',
]

const ranks = [26, 19, 38, 29, 21]

const [shown, tenet] = unwind(ranks, questions)
// shown => [
//   'I have the tools that I need.',
//   'I have time to do good work.',
//   'I like my work.',
//   'I know what my goals are.',
//   'My team listens to me.',
// ]
// tenet => [1, 4, 0, 3, 2]
```

The tenet tells you where each shown question came from. The first question on the screen is question 1 of the original list, the second is question 4, and so on. The count starts at 0.

## Put the Answers Back

The tenet is also an array of ranks. If you sort the answers by the tenet, they go back to the original order.

```js
const shownAnswers = [4, 2, 5, 1, 3]

const [answers] = unwind(tenet, shownAnswers)
// answers => [5, 4, 3, 1, 2]
```

This person gave "I like my work" a 5. It was the third question on the screen, and the 5 is now first, in the same position as the question in `questions`.

Frequently there is more than one array to restore, such as the answers and the seconds that each answer took. The `curried` version takes the tenet one time, and you can use the result on each array.

```js
import { curried } from 'sort-unwind'
import { head, map, pipe } from 'ramda'

const restore = pipe(curried(tenet), head)

const shownSeconds = [8, 6, 3, 9, 5]

map(restore, [shownAnswers, shownSeconds])
// => [[5, 4, 3, 1, 2], [3, 8, 5, 9, 6]]
```

If a person skips a question, put a `null` in its position. Do not remove the position, because then the answers after it move to the wrong questions.

## Get the Ranks From a Seed

The ranks above are constants. You can make them with `Math.random()`, but then you must save the tenet for each person. If you lose it, you cannot know which answer goes with which question.

With pcg, the same seed always gives the same ranks. A generator takes a seed and a stream id, and a survey has a good value for each: the id of the person and the id of the survey.

```js
import { createPcg32, randomInt, randomList } from 'pcg'

const createRanks = (length) =>
  pipe(
    (survey, person) => createPcg32({}, person, survey),
    randomList(length, randomInt(0, 2 ** 32)),
    map(head)
  )

createRanks(questions.length)(2026, 1138)
// => [2633494779, 1902135799, 3806437704, 2989809733, 2138251602]
```

`randomList` returns pairs of a value and the next state of the generator. `map(head)` keeps only the values. These ranks give the same order as the small constants above, because only their relative order is important.

Now the two halves of the survey are two pure functions.

```js
const shuffle = (survey, person, values) =>
  unwind(createRanks(values.length)(survey, person), values)[0]

const unshuffle = (survey, person, values) => {
  const ranks = createRanks(values.length)(survey, person)
  const [, tenet] = unwind(ranks, values)
  return unwind(tenet, values)[0]
}

shuffle(2026, 1138, questions)
// the same five questions as in `shown`, each time

unshuffle(2026, 1138, shownAnswers)
// => [5, 4, 3, 1, 2]
```

There is no order to save in the database and none to send from the browser to the server. If the person loads the page again, the questions do not move. If you find a strange answer six months later, you can see the survey exactly as that person saw it.

## Is It Fair?

Consecutive ids are a usual cause of bad shuffles, because similar seeds can give similar numbers. I made the order for the persons 1 to 120,000 in survey 2026 and counted the results. Five questions have 120 possible orders, so each order must occur about 1,000 times.

All 120 orders occurred. The chi-squared value was 117.7 with 119 degrees of freedom, which is what you expect from a fair shuffle.

## Things to Know

- **Do not change the list during a survey.** The ranks depend on the number of questions, and the tenet depends on their positions. If you add, remove or move a question, use a new survey id and keep the old list for the old answers.
- **Save the answers in the order that you received them, or in the original order, but record which.** The two look the same in a database.
- **pcg is not for secrets.** A person who knows the seed can calculate the order. For a survey this is not a problem. For an exam with money on it, use a different generator.

## Source

Both packages are on npm, as [sort-unwind](https://www.npmjs.com/package/sort-unwind) and [pcg](https://www.npmjs.com/package/pcg). The source is at [github.com/philihp/sort-unwind](https://github.com/philihp/sort-unwind) and [github.com/philihp/pcg](https://github.com/philihp/pcg).
