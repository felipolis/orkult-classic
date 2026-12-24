-- Up Migration

-- "Pergunte aos amigos". Few, with answers that come one from each friend: kept beside the
-- testimonials.
CREATE TABLE questions (
  id uuid PRIMARY KEY,
  asker_id bigint NOT NULL,
  text text NOT NULL CHECK (text <> ''),
  label text NOT NULL,
  -- The label in lower case and without accents, to find who answers well about it.
  label_key text NOT NULL,
  -- Asked among all friends. Otherwise only those in "asked" ever see it.
  among_friends boolean NOT NULL,
  asked_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX questions_by_asker ON questions (asker_id, asked_at DESC);

-- Who was told of each question: the friends chosen, or the ones who may know.
CREATE TABLE asked (
  question_id uuid NOT NULL REFERENCES questions ON DELETE CASCADE,
  user_id bigint NOT NULL,
  -- "não responder", or answered: it no longer waits for them.
  done boolean NOT NULL DEFAULT false,
  PRIMARY KEY (question_id, user_id)
);
CREATE INDEX asked_waiting ON asked (user_id) WHERE NOT done;

CREATE TABLE answers (
  id uuid PRIMARY KEY,
  question_id uuid NOT NULL REFERENCES questions ON DELETE CASCADE,
  author_id bigint NOT NULL,
  text text NOT NULL CHECK (text <> ''),
  -- Written by someone the asker ignores: only its author sees it, and never learns of it.
  hidden boolean NOT NULL,
  thanked boolean NOT NULL DEFAULT false,
  -- The asker opened the page with it.
  seen boolean NOT NULL DEFAULT false,
  answered_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (question_id, author_id)
);
CREATE INDEX answers_by_author ON answers (author_id);
