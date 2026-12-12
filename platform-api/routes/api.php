<?php

use App\Http\Controllers\Api\V1\AcademyStudentAccessCodeController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\CurriculumAdministrationController;
use App\Http\Controllers\Api\V1\InstitutionAdministrationController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->name('api.v1.')->group(function (): void {
    Route::post('/auth/tokens', [AuthController::class, 'issueToken'])->middleware('throttle:6,1')->name('auth.tokens.store');
    Route::post('/student-access-codes/redeem', [AcademyStudentAccessCodeController::class, 'redeem'])->middleware('throttle:6,1')->name('student-access-codes.redeem');

    Route::middleware(['auth:sanctum', 'abilities:desktop'])->group(function (): void {
        Route::get('/me', [AuthController::class, 'currentUser'])->name('me');
        Route::delete('/auth/tokens/current', [AuthController::class, 'revokeCurrentToken'])->name('auth.tokens.current.destroy');

        Route::prefix('platform')->name('platform.')->group(function (): void {
            Route::get('/institutions', [InstitutionAdministrationController::class, 'index'])->name('institutions.index');
            Route::post('/institutions', [InstitutionAdministrationController::class, 'store'])->name('institutions.store');
            Route::get('/institutions/{organization}/curricula', [CurriculumAdministrationController::class, 'available'])->name('institutions.curricula.index');
            Route::post('/institutions/{organization}/curriculum-adoptions', [CurriculumAdministrationController::class, 'adopt'])->name('institutions.curriculum-adoptions.store');
            Route::post('/institutions/{organization}/curriculum-adoptions/{curriculumAdoption}/configuration-revisions', [CurriculumAdministrationController::class, 'createConfigurationRevision'])->name('institutions.curriculum-adoptions.configuration-revisions.store');
            Route::post('/institutions/{organization}/curriculum-adoptions/{curriculumAdoption}/configuration-revisions/{configurationRevision}/activate', [CurriculumAdministrationController::class, 'activateConfigurationRevision'])->name('institutions.curriculum-adoptions.configuration-revisions.activate');
            Route::get('/institutions/{organization}/curriculum-adoptions/{curriculumAdoption}/student-access-codes', [AcademyStudentAccessCodeController::class, 'index'])->name('institutions.student-access-codes.index');
            Route::post('/institutions/{organization}/curriculum-adoptions/{curriculumAdoption}/student-access-codes', [AcademyStudentAccessCodeController::class, 'issue'])->middleware('throttle:10,1')->name('institutions.student-access-codes.store');
            Route::delete('/institutions/{organization}/curriculum-adoptions/{curriculumAdoption}/student-access-codes/{studentAccessCode}', [AcademyStudentAccessCodeController::class, 'revoke'])->name('institutions.student-access-codes.revoke');
            Route::post('/curricula', [CurriculumAdministrationController::class, 'storeGlobal'])->name('curricula.store');
            Route::post('/curricula/{globalCurriculum}/versions', [CurriculumAdministrationController::class, 'storeVersion'])->name('curricula.versions.store');
            Route::post('/curriculum-versions/{curriculumVersion}/publish', [CurriculumAdministrationController::class, 'publish'])->name('curriculum-versions.publish');
        });

    });
});
