-- Pictures that users upload for their account, already cropped to a square by the browser. One per account.
CREATE TABLE user_avatars
(
    user_id      UUID PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    content_type VARCHAR(20)              NOT NULL,
    data         BYTEA                    NOT NULL,
    updated_at   TIMESTAMP WITH TIME ZONE NOT NULL
);
