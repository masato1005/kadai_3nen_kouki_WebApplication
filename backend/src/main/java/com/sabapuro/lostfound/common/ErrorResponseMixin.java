package com.sabapuro.lostfound.common;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.sabapuro.lostfound.dto.ErrorResponse;
import com.sabapuro.lostfound.dto.ErrorResponseDetails;
import org.springframework.boot.jackson.JacksonMixin;

@JacksonMixin(ErrorResponse.class)
abstract class ErrorResponseMixin {
    @JsonInclude(JsonInclude.Include.NON_NULL)
    abstract ErrorResponseDetails getDetails();
}
