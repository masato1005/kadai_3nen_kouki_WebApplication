package com.sabapuro.lostfound.me;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.sabapuro.lostfound.dto.StudentInfo;

@Repository
public class MeRepository {
    private final JdbcClient jdbc;

    public MeRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public StudentInfo getStudentMe(String studentId) {
        return jdbc.sql("SELECT id, name FROM students WHERE id = :id")
                .param("id", studentId)
                .query((rs, row) -> new StudentInfo(rs.getString("id"), rs.getString("name")))
                .single();
    }
}
