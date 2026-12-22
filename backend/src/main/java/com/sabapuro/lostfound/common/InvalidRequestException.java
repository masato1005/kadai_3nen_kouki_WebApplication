package com.sabapuro.lostfound.common;

/** Input errors whose messages are safe to return to the client. */
public class InvalidRequestException extends RuntimeException {
    public InvalidRequestException(String message) {
        super(message);
    }
}
