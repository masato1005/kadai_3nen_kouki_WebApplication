package com.sabapuro.lostfound.managelostitem;

import java.util.LinkedHashSet;
import java.util.Set;

import org.springframework.boot.jackson.JacksonComponent;

import com.sabapuro.lostfound.common.InvalidRequestException;
import com.sabapuro.lostfound.dto.FoundItemReplaceData;
import com.sabapuro.lostfound.dto.ItemStatus;

import tools.jackson.core.JsonParser;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ValueDeserializer;
import tools.jackson.databind.node.ObjectNode;

@JacksonComponent
public class FoundItemReplaceDataDeserializer extends ValueDeserializer<FoundItemReplaceData> {
    private static final Set<String> EDIT_FIELDS = Set.of("categoryId", "subcategoryId", "colorIds", "foundDay",
            "foundTimeSlot", "buildingId", "floorId", "foundPlace", "isPublic", "itemStatus", "removedImageIds");

    @Override
    public FoundItemReplaceData deserialize(JsonParser parser, DeserializationContext context) {
        if (!(context.readTree(parser) instanceof ObjectNode input)
                || !EDIT_FIELDS.equals(Set.copyOf(input.propertyNames()))) {
            throw invalid();
        }
        JsonNode status = input.get("itemStatus");
        if (!status.isString()) {
            throw invalid();
        }
        ItemStatus itemStatus;
        try {
            itemStatus = ItemStatus.fromValue(status.asString());
        } catch (IllegalArgumentException e) {
            throw invalid();
        }
        JsonNode removed = input.get("removedImageIds");
        if (!removed.isArray()) {
            throw invalid();
        }
        Set<Integer> removedIds = new LinkedHashSet<>();
        for (JsonNode id : removed) {
            if (!id.isIntegralNumber() || !id.canConvertToInt() || id.intValue() < 1 || !removedIds.add(id.intValue())) {
                throw invalid();
            }
        }

        ObjectNode sharedFields = input.deepCopy();
        sharedFields.remove("itemStatus");
        sharedFields.remove("removedImageIds");
        var data = FoundItemRegistrationRequest.parse(sharedFields);
        return new FoundItemReplaceData(data.categoryId(), data.subcategoryId(), new LinkedHashSet<>(data.colorIds()),
                data.foundDay(), data.foundTimeSlot(), data.buildingId(), data.floorId(), data.foundPlace(),
                data.isPublic(), itemStatus, removedIds);
    }

    private InvalidRequestException invalid() {
        return new InvalidRequestException("更新内容の形式・必須項目・範囲を確認してください");
    }
}
