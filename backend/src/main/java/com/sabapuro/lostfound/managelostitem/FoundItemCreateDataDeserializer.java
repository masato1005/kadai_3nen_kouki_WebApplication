package com.sabapuro.lostfound.managelostitem;

import org.springframework.boot.jackson.JacksonComponent;

import com.sabapuro.lostfound.dto.FoundItemCreateData;

import tools.jackson.core.JsonParser;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;

@JacksonComponent
public class FoundItemCreateDataDeserializer extends ValueDeserializer<FoundItemCreateData> {
    @Override
    public FoundItemCreateData deserialize(JsonParser parser, DeserializationContext context) {
        return FoundItemRegistrationRequest.parse(context.readTree(parser)).toData();
    }
}
