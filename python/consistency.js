Guide.python('consistency', {
  walk: {
    intro: 'You know the posts feature well. Today you have a bug in comments, a feature you have never opened. See how much you can predict before reading it.',
    code: `
# shop/comments/service.py
from shop.shared.api import ApiError, api
from shop.shared.config import MAX_PAGE_SIZE
from shop.shared.errors import AppError

from .models import Comment


def get_comments_by_post_id(post_id):
    try:
        rows = api.get(
            f"/posts/{post_id}/comments",
            limit=MAX_PAGE_SIZE,
        )
    except ApiError as err:
        raise AppError("comments not loaded", post_id) from err
    return [Comment(**row) for row in rows]


def delete_comment_by_id(comment_id):
    try:
        api.delete(f"/comments/{comment_id}")
    except ApiError as err:
        raise AppError("comment not deleted", comment_id) from err`,
    steps: [
      { title: 'Guess where the file is', text: 'Posts keep their server calls in `shop/posts/service.py`. Swap the word and you have the path here. You opened the right file without a search.', lines: [1], state: [['Files opened', '1', 'ok'], ['Searches', '0', 'ok']] },
      { title: 'Skim the imports', text: 'Shared code comes first, then files from this folder, each group in alphabetical order. You can see what the file depends on at a glance.', lines: [2, 3, 4, 6], state: [['Shared', '3'], ['From this folder', '1']] },
      { title: 'Read the shape of a name', text: 'Python has an agreed style, called PEP 8: `MAX_PAGE_SIZE` is a fixed value, `Comment` is a class, and `get_comments_by_post_id` is a function. The shape tells you before you look. If an older project uses another style throughout, follow the project.', lines: [3, 6, 9], state: [['MAX_PAGE_SIZE', 'fixed value'], ['Comment', 'class'], ['get_comments_by_post_id', 'function']] },
      { title: 'Guess the function name', text: 'Posts have `get_posts_by_user_id`, so comments have `get_comments_by_post_id`. A search for `get_comments` finds it, and finds every place that calls it.', lines: [9], state: [['Pattern', 'verb, thing, by, key'], ['Your guess', 'correct', 'ok']] },
      { title: 'Expect the same failure', text: 'Every service raises the same kind of error, with the id. A page that handles a failed post can handle a failed comment with the same code. `from err` keeps the first error in the traceback.', lines: [15, 16], state: [['On failure', 'raises AppError'], ['Carries', 'post_id, err']] },
      { title: 'Spot the odd one out', text: 'The second function has the same shape as the first. When everything matches, a missing `try` or a strange name stands out in review, and is probably a mistake.', lines: [20, 21, 22, 23, 24], state: [['New patterns to learn', '0', 'ok']] },
    ],
  },

  labNote: 'The simulator searches a JavaScript project. Set the team convention to `snake_case` to see the names a Python project would use.',

  compare: [
    {
      wrong: `
userName = "Ana"
UserAge = 25
MAX_retries = 3


def Get_User(id): ...
def fetchuser(id): ...


class user_card: ...`,
      right: `
user_name = "Ana"
user_age = 25
MAX_RETRIES = 3


def get_user_by_id(user_id): ...
def get_user_by_email(email): ...


class UserCard: ...`,
      why: 'Each shape now has one meaning: `snake_case` for values and functions, `CapWords` for classes, capitals for fixed settings. Python does not enforce this, so a tool has to. `ruff` catches some of these, such as `Get_User` and `user_card`, once you turn on its `N` rules. Review has to catch the rest. The parameter changed too, because `id` hides a built-in function.',
    },
    { keep: 'This one is about React components and hooks. The Python habit is the same: give every route function one shape. Load the data, return a 404 if it is missing, then build the reply.' },
    {
      wrong: `
from .cards import UserCard
import httpx
from datetime import datetime
from shop.shared.dates import format_date
import os
from datetime import timedelta
from shop.shared.config import API_URL`,
      right: `
import os
from datetime import datetime, timedelta

import httpx

from shop.shared.config import API_URL
from shop.shared.dates import format_date

from .cards import UserCard`,
      why: 'What comes with Python, then installed packages, then your own code. The double import from `datetime` was hard to see on the left. `ruff check --select I --fix` sorts them for you. `ruff format` alone leaves the order as it is.',
    },
    {
      wrong: `
def get_users():
    try:
        return api.get("/users")
    except ApiError as err:
        print(err)


def get_posts():
    return api.get("/posts")`,
      right: `
def get_users():
    try:
        return api.get("/users")
    except ApiError as err:
        raise AppError("users not loaded") from err


def get_posts():
    try:
        return api.get("/posts")
    except ApiError as err:
        raise AppError("posts not loaded") from err`,
      why: 'On the left, a failed `get_users` returns `None` and a failed `get_posts` raises, so every caller has to know which is which. A Python function that ends without a `return` gives back `None`, and nothing warns you.',
    },
    {
      wrong: `
from shop.users.db import load_user
from shop.posts.services.post_service import fetch
from shop.comments import helpers

user = load_user(7)
post = fetch(12)
comment = helpers.comment(31)`,
      right: `
# shop/
#   users/     models.py  service.py
#   posts/     models.py  service.py
#   comments/  models.py  service.py
from shop.comments.service import get_comment_by_id
from shop.posts.service import get_post_by_id
from shop.users.service import get_user_by_id

user = get_user_by_id(7)
post = get_post_by_id(12)
comment = get_comment_by_id(31)`,
      why: 'In Python the folder layout is also the import path, so a messy tree shows up at the top of every file. On the right you can type the import for a feature you have never opened. Leave out a file a feature does not need.',
    },
  ],

  quiz: [
    { q: 'An old Python project names its functions in `camelCase`. You prefer `snake_case`. What do you write?', options: ['`snake_case` in new files only', '`camelCase`, like the rest', '`snake_case`, and rename as you go'], answer: 1, why: 'PEP 8 itself puts consistency inside a project first. If the team wants to switch, do it in one planned change.' },
    { q: 'Why did ignoring upper and lower case not fix the mixed codebase in the simulator?', options: ['Some calls use different words', 'Search tools cannot ignore case', 'The files were in different folders'], answer: 0, why: 'It finds `GetUserByID`, but `fetchUser` and `loadUserData` share no spelling with your search.' },
    { q: 'What is the best way to keep spacing and quotes the same everywhere?', options: ['Point it out in code review', 'Write it in a guide and trust people', 'Let a tool such as `ruff format` do it on every save'], answer: 2, why: 'A formatter never forgets and never argues. Reviews can then be about what the code does.' },
  ],
});
