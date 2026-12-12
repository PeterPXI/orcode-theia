<?php

use App\Http\Controllers\PlatformAdmin\AcademyStudentAccessCodeAdminController;
use App\Http\Controllers\PlatformAdmin\PlatformAdminSessionController;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('welcome');
});

Route::get('/platform-admin/login', [PlatformAdminSessionController::class, 'showLogin'])->name('platform-admin.login');
Route::post('/platform-admin/login', [PlatformAdminSessionController::class, 'login'])->middleware('throttle:6,1')->name('platform-admin.authenticate');

Route::prefix('/platform-admin')->name('platform-admin.')->middleware('platform.super-admin')->group(function (): void {
    Route::post('/logout', [PlatformAdminSessionController::class, 'logout'])->name('logout');
    Route::get('/student-codes', [AcademyStudentAccessCodeAdminController::class, 'index'])->name('student-codes');
    Route::scopeBindings()->prefix('/institutions/{organization}/curriculum-adoptions/{curriculumAdoption}/student-access-codes')->name('student-access-codes.')->group(function (): void {
        Route::post('/', [AcademyStudentAccessCodeAdminController::class, 'issue'])->middleware('throttle:10,1')->name('store');
        Route::delete('/{studentAccessCode}', [AcademyStudentAccessCodeAdminController::class, 'revoke'])->name('revoke');
    });
});
