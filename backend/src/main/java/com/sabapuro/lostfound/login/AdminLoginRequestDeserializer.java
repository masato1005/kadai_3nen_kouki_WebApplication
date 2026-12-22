package com.sabapuro.lostfound.login;

import com.sabapuro.lostfound.common.InvalidRequestException;
import com.sabapuro.lostfound.dto.AdminLoginRequest;
import org.springframework.boot.jackson.JacksonComponent;
import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;

@JacksonComponent
public class AdminLoginRequestDeserializer extends ValueDeserializer<AdminLoginRequest> {
    @Override
    public AdminLoginRequest deserialize(JsonParser parser, DeserializationContext context) {
        if (parser.isExpectedStartObjectToken() && "pin".equals(parser.nextName())
                && parser.nextToken() == JsonToken.VALUE_STRING) {
            String pin = parser.getString();
            if (parser.nextToken() == JsonToken.END_OBJECT) {
                return new AdminLoginRequest(pin);
            }
        }
        throw new InvalidRequestException("pinのみを文字列で指定してください");
    }
}
