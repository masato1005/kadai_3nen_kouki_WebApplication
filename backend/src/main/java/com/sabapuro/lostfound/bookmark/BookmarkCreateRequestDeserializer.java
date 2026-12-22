package com.sabapuro.lostfound.bookmark;

import com.sabapuro.lostfound.common.InvalidRequestException;
import com.sabapuro.lostfound.dto.BookmarkCreateRequest;
import org.springframework.boot.jackson.JacksonComponent;
import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;

@JacksonComponent
public class BookmarkCreateRequestDeserializer extends ValueDeserializer<BookmarkCreateRequest> {
    @Override
    public BookmarkCreateRequest deserialize(JsonParser parser, DeserializationContext context) {
        if (!parser.isExpectedStartObjectToken() || !"itemId".equals(parser.nextName())
                || parser.nextToken() != JsonToken.VALUE_NUMBER_INT) {
            throw invalidRequest();
        }
        int itemId = parser.getIntValue();
        if (itemId < 1 || parser.nextToken() != JsonToken.END_OBJECT) {
            throw invalidRequest();
        }
        return new BookmarkCreateRequest(itemId);
    }

    private InvalidRequestException invalidRequest() {
        return new InvalidRequestException("itemIdのみを1以上の整数で指定してください");
    }
}
