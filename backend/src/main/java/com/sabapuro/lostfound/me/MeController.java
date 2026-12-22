package com.sabapuro.lostfound.me;

import org.springframework.dao.DataAccessException;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.ExceptionHandler;

import com.sabapuro.lostfound.api.MeApi;
import com.sabapuro.lostfound.dto.AdminLoginResponse;
import com.sabapuro.lostfound.dto.ErrorResponse;
import com.sabapuro.lostfound.dto.StudentInfo;

@Controller
public class MeController implements MeApi {
    private final MeService service;

    public MeController(MeService service) {
        this.service = service;
    }

    @Override
    public ResponseEntity<StudentInfo> getStudentMe() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();

        String studentId = authentication.getName();
        StudentInfo response = service.getStudentMe(studentId);

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(response);
    }

    @Override
    public ResponseEntity<AdminLoginResponse> getAdminMe() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(new AdminLoginResponse(AdminLoginResponse.RoleEnum.ADMIN));
    }

    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<ErrorResponse> handleDatabaseError(
            DataAccessException exception) {

        ErrorResponse error = new ErrorResponse();
        error.setCode("STUDENT_INFO_UNAVAILABLE");
        error.setMessage("学生情報を取得できません");

        return ResponseEntity.internalServerError()
                .cacheControl(CacheControl.noStore())
                .body(error);
    }

}
