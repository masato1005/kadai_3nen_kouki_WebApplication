package com.sabapuro.lostfound.managelostitem;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import tools.jackson.databind.JsonNode;
import com.sabapuro.lostfound.common.InvalidRequestException;
import com.sabapuro.lostfound.dto.FoundItemCreateData;

/** Validates the wire representation before generated Set fields can discard duplicates. */
record FoundItemRegistrationRequest(int categoryId, Integer subcategoryId, List<Integer> colorIds,
        LocalDate foundDay, Integer foundTimeSlot, int buildingId, Integer floorId,
        String foundPlace, boolean isPublic) {
    private static final Set<String> INPUT_FIELDS = Set.of("categoryId", "subcategoryId", "colorIds",
            "foundDay", "foundTimeSlot", "buildingId", "floorId", "foundPlace", "isPublic");

    static FoundItemRegistrationRequest parse(JsonNode json) {
        if (json == null || !json.isObject()) throw invalid();
        for (String field : json.propertyNames()) {
            if (!INPUT_FIELDS.contains(field)) throw invalid();
        }
        Integer category = integer(json, "categoryId", true, 1, Integer.MAX_VALUE);
        Integer building = integer(json, "buildingId", true, 1, Integer.MAX_VALUE);
        Integer subcategory = integer(json, "subcategoryId", false, 1, Integer.MAX_VALUE);
        Integer floor = integer(json, "floorId", false, 1, Integer.MAX_VALUE);
        Integer hour = integer(json, "foundTimeSlot", false, 0, 23);
        JsonNode date = json.get("foundDay");
        if (date == null || !date.isString()) throw invalid();
        LocalDate day;
        try {
            day = LocalDate.parse(date.asString());
        } catch (DateTimeParseException exception) {
            throw invalid();
        }
        List<Integer> colors = new ArrayList<>();
        JsonNode colorArray = json.get("colorIds");
        if (colorArray != null) {
            if (!colorArray.isArray() || colorArray.size() > 3) throw invalid();
            for (JsonNode color : colorArray) {
                if (!color.isIntegralNumber() || !color.canConvertToInt() || color.intValue() < 1) throw invalid();
                colors.add(color.intValue());
            }
        }
        if (new HashSet<>(colors).size() != colors.size()) throw invalid();
        JsonNode place = json.get("foundPlace");
        String foundPlace = null;
        if (place != null && !place.isNull()) {
            if (!place.isString()) throw invalid();
            foundPlace = place.asString();
            if (foundPlace.codePointCount(0, foundPlace.length()) > 50) throw invalid();
        }
        JsonNode publicFlag = json.get("isPublic");
        if (publicFlag != null && !publicFlag.isBoolean()) throw invalid();
        return new FoundItemRegistrationRequest(category, subcategory, List.copyOf(colors), day, hour,
                building, floor, foundPlace, publicFlag != null && publicFlag.booleanValue());
    }

    FoundItemCreateData toData() {
        return new FoundItemCreateData(categoryId, foundDay, buildingId).subcategoryId(subcategoryId)
                .colorIds(new LinkedHashSet<>(colorIds)).foundTimeSlot(foundTimeSlot).floorId(floorId)
                .foundPlace(foundPlace).isPublic(isPublic);
    }

    private static Integer integer(JsonNode object, String name, boolean required, int min, int max) {
        JsonNode value = object.get(name);
        if (value == null || value.isNull()) {
            if (required) throw invalid();
            return null;
        }
        if (!value.isIntegralNumber() || !value.canConvertToInt()) throw invalid();
        int number = value.intValue();
        if (number < min || number > max) throw invalid();
        return number;
    }

    private static InvalidRequestException invalid() {
        return new InvalidRequestException("登録内容の形式・必須項目・範囲を確認してください");
    }
}
