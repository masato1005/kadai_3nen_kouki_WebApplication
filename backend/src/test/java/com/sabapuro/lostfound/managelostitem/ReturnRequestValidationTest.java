
package com.sabapuro.lostfound.managelostitem;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import com.sabapuro.lostfound.dto.ReturnRequest;

import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;

class ReturnRequestValidationTest {

    private static ValidatorFactory factory;
    private static Validator validator;

    @BeforeAll
    static void setUp() {
        factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @AfterAll
    static void tearDown() {
        factory.close();
    }

    // 学生IDが最大文字数（10文字）を超えた場合にバリデーションエラーになることを確認する
    @Test
    void rejectsReceiverStudentIdExceedingMaxLength() {
        ReturnRequest request = new ReturnRequest(
                "12345678901",
                "テスト太郎",
                "担当者");

        assertThat(validator.validate(request)).isNotEmpty();
    }

    // 返却対象の学生名が最大文字数（20文字）を超えた場合にバリデーションエラーになることを確認する
    @Test
    void rejectsReceiverStudentNameExceedingMaxLength() {
        ReturnRequest request = new ReturnRequest(
                "0000000001",
                "あ".repeat(21),
                "担当者");

        assertThat(validator.validate(request)).isNotEmpty();
    }

    // 返却担当者名が最大文字数（20文字）を超えた場合にバリデーションエラーになることを確認する
    @Test
    void rejectsHandlerExceedingMaxLength() {
        ReturnRequest request = new ReturnRequest(
                "0000000001",
                "テスト太郎",
                "あ".repeat(21));

        assertThat(validator.validate(request)).isNotEmpty();
    }
}
