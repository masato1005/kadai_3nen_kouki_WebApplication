package com.sabapuro.lostfound.common;

import java.util.stream.StreamSupport;

import org.apache.tomcat.util.http.fileupload.impl.FileSizeLimitExceededException;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DuplicateKeyException;
import java.sql.SQLException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.InternalAuthenticationServiceException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.transaction.TransactionException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import com.sabapuro.lostfound.dto.ErrorResponse;
import com.sabapuro.lostfound.login.AuthController;
import com.sabapuro.lostfound.me.MeController;
import com.sabapuro.lostfound.managelostitem.ManageLostItemController;
import com.sabapuro.lostfound.options.ItemOptionsController;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import jakarta.validation.ElementKind;

@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {
    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    private final Environment environment;

    public GlobalExceptionHandler(Environment environment) {
        this.environment = environment;
    }

    @Override
    protected ResponseEntity<Object> handleExceptionInternal(Exception exception, Object body,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        // Keep framework status codes and headers (for example Allow on 405),
        // but never return exception messages or binding values to the client.
        if (status.is5xxServerError()) {
            logFailure(exception);
        }
        return super.handleExceptionInternal(exception, responseFor(status, request), noStore(headers), status, request);
    }

    @Override
    protected ResponseEntity<Object> handleMaxUploadSizeExceededException(MaxUploadSizeExceededException exception,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        String message = ImageUploadException.REQUEST_TOO_LARGE;
        for (Throwable cause = exception.getCause(); cause != null; cause = cause.getCause()) {
            if (cause instanceof FileSizeLimitExceededException fileLimit
                    && ("images".equals(fileLimit.getFieldName()) || "newImages".equals(fileLimit.getFieldName()))) {
                message = ImageUploadException.FILE_TOO_LARGE;
                break;
            }
        }
        return super.handleExceptionInternal(exception, new ErrorResponse("PAYLOAD_TOO_LARGE", message),
                noStore(headers), status, request);
    }

    @Override
    protected ResponseEntity<Object> handleMissingServletRequestPart(MissingServletRequestPartException exception,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        if ("images".equals(exception.getRequestPartName()) && request instanceof ServletWebRequest servletRequest
                && isController(servletRequest.getRequest(), ManageLostItemController.class)) {
            return super.handleExceptionInternal(exception, new ErrorResponse("INVALID_REQUEST", "写真を1枚以上追加してください。"),
                    noStore(headers), status, request);
        }
        return super.handleMissingServletRequestPart(exception, headers, status, request);
    }

    @ExceptionHandler(ImageUploadException.class)
    public ResponseEntity<Object> handleImageUpload(ImageUploadException exception) {
        if (exception.status().is5xxServerError()) {
            logFailure(exception.getCause() == null ? exception : exception.getCause());
        }
        String code = exception.status().is5xxServerError() ? "INTERNAL_SERVER_ERROR" : "PAYLOAD_TOO_LARGE";
        return error(exception.status(), code, exception.getMessage());
    }

    @ExceptionHandler(InvalidRequestException.class)
    public ResponseEntity<Object> handleInvalidRequest(InvalidRequestException exception) {
        return error(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", exception.getMessage());
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<Object> handleConstraintViolation(
            ConstraintViolationException exception, ServletWebRequest request) {
        var violations = exception.getConstraintViolations();
        boolean invalidControllerInput = !violations.isEmpty() && violations.stream().allMatch(violation ->
                isController(request.getRequest(), violation.getRootBeanClass())
                        && StreamSupport.stream(violation.getPropertyPath().spliterator(), false)
                                .anyMatch(node -> node.getKind() == ElementKind.PARAMETER));
        if (invalidControllerInput) {
            return error(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "入力内容が正しくありません");
        }
        return handleUnexpectedError(exception, request);
    }

    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<Object> handleDatabaseError(DataAccessException exception, HttpServletRequest request) {
        if (isController(request, MeController.class)) {
            logFailure(exception);
            return error(HttpStatus.INTERNAL_SERVER_ERROR, "STUDENT_INFO_UNAVAILABLE", "学生情報を取得できません");
        }
        if (exception instanceof DuplicateKeyException) {
            return error(HttpStatus.CONFLICT, "REGISTRATION_CONFLICT", "登録内容が競合しています");
        }
        if (isController(request, ManageLostItemController.class) && isForeignKeyViolation(exception)) {
            return error(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "分類・色・場所の選択肢または所属関係が不正です");
        }
        logFailure(exception);
        return error(HttpStatus.INTERNAL_SERVER_ERROR, "DATABASE_ERROR", "データベース処理に失敗しました");
    }

    @ExceptionHandler(TransactionException.class)
    public ResponseEntity<Object> handleTransactionError(TransactionException exception) {
        logFailure(exception);
        return error(HttpStatus.INTERNAL_SERVER_ERROR, "TRANSACTION_ERROR", "登録処理に失敗しました");
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<Object> handleAuthenticationError(AuthenticationException exception, HttpServletRequest request) {
        if (isController(request, AuthController.class)) {
            return error(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "認証情報が正しくありません");
        }
        return error(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "ログインが必要です");
    }

    @ExceptionHandler(InternalAuthenticationServiceException.class)
    public ResponseEntity<Object> handleAuthenticationServiceFailure(InternalAuthenticationServiceException exception) {
        logFailure(exception);
        return error(HttpStatus.INTERNAL_SERVER_ERROR, "AUTHENTICATION_UNAVAILABLE", "認証処理を実行できません");
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Object> handleAccessDenied(AccessDeniedException exception) {
        return error(HttpStatus.FORBIDDEN, "FORBIDDEN", "この操作を実行する権限がありません");
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Object> handleUnexpectedError(Exception exception, WebRequest request) {
        logFailure(exception);
        return error(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_SERVER_ERROR", unexpectedErrorMessage(request));
    }

    @ExceptionHandler(InvalidStateException.class)
    public ResponseEntity<Object> handleInvalidState(InvalidStateException exception) {
        return error(HttpStatus.CONFLICT, "INVALID_STATE", exception.getMessage());
    }

    private ErrorResponse responseFor(HttpStatusCode status, WebRequest request) {
        return switch (status.value()) {
            case 400 -> new ErrorResponse("INVALID_REQUEST", "入力内容が正しくありません");
            case 404 -> new ErrorResponse("NOT_FOUND", "対象が見つかりません");
            case 405 -> new ErrorResponse("METHOD_NOT_ALLOWED", "このHTTPメソッドは利用できません");
            case 409 -> new ErrorResponse("INVALID_STATE", "この状態では操作できません");
            case 413 -> new ErrorResponse("PAYLOAD_TOO_LARGE", "送信データの容量が上限を超えています");
            case 415 -> new ErrorResponse("UNSUPPORTED_MEDIA_TYPE", "送信データの形式が正しくありません");
            default -> status.is5xxServerError()
                    ? new ErrorResponse("INTERNAL_SERVER_ERROR", unexpectedErrorMessage(request))
                    : new ErrorResponse("INVALID_REQUEST", "リクエストを処理できません");
        };
    }

    private String unexpectedErrorMessage(WebRequest request) {
        if (request instanceof ServletWebRequest servletRequest
                && isController(servletRequest.getRequest(), ItemOptionsController.class)) {
            return "選択肢を取得できませんでした";
        }
        return "登録処理に失敗しました";
    }

    private ResponseEntity<Object> error(HttpStatus status, String code, String message) {
        return new ResponseEntity<>(new ErrorResponse(code, message), noStore(HttpHeaders.EMPTY), status);
    }

    private HttpHeaders noStore(HttpHeaders headers) {
        HttpHeaders result = new HttpHeaders();
        result.putAll(headers);
        result.setCacheControl("no-store");
        return result;
    }

    private void logFailure(Throwable exception) {
        // 本番ではSQLや認証情報が例外メッセージに混ざる恐れがあるため、型名のみ出力する。
        // local プロファイルのときだけ、原因調査のためスタックトレースも出力する。
        if (environment.acceptsProfiles(Profiles.of("local"))) {
            log.error("API処理の失敗（localのみ詳細出力）: errorType={}",
                    exception.getClass().getSimpleName(), exception);
            return;
        }
      
        // 本番環境では例外の種類のみ出力する
        // SQL, uploaded content and credentials can be embedded in exception messages.
        log.error("API処理の失敗: errorType={}", exception.getClass().getSimpleName());
    }

    private boolean isForeignKeyViolation(Throwable exception) {
        for (Throwable cause = exception; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sql && "23503".equals(sql.getSQLState())) return true;
        }
        return false;
    }

    private boolean isController(HttpServletRequest request, Class<?> controllerType) {
        Object handler = request.getAttribute(HandlerMapping.BEST_MATCHING_HANDLER_ATTRIBUTE);
        return handler instanceof HandlerMethod method && controllerType.isAssignableFrom(method.getBeanType());
    }
}