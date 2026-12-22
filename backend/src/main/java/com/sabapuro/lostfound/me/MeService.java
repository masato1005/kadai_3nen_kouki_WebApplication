package com.sabapuro.lostfound.me;

import org.springframework.stereotype.Service;

import com.sabapuro.lostfound.dto.StudentInfo;

@Service
public class MeService {
    private final MeRepository repository;

    public MeService(MeRepository repository) {
        this.repository = repository;
    }

    public StudentInfo getStudentMe(String studentId) {
        return repository.getStudentMe(studentId);
    }
}
