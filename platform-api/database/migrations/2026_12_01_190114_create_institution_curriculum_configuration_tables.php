<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('curriculum_adoptions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('organization_id')->constrained()->restrictOnDelete();
            $table->foreignId('global_curriculum_id')->constrained('global_curricula')->restrictOnDelete();
            $table->string('label');
            $table->string('status')->default('active');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['organization_id', 'global_curriculum_id', 'label']);
        });

        Schema::create('curriculum_adoption_revisions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('curriculum_adoption_id')->constrained()->restrictOnDelete();
            $table->foreignId('curriculum_version_id')->constrained()->restrictOnDelete();
            $table->unsignedInteger('revision_number');
            $table->string('status')->default('draft');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('activated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('activated_at')->nullable();
            $table->timestamps();
            $table->unique(['curriculum_adoption_id', 'revision_number']);
            $table->index(['curriculum_adoption_id', 'status']);
        });

        Schema::create('institution_config_revisions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('curriculum_adoption_revision_id')->constrained()->restrictOnDelete();
            $table->foreignId('parent_revision_id')->nullable()->constrained('institution_config_revisions')->restrictOnDelete();
            $table->unsignedInteger('revision_number');
            $table->string('status')->default('draft');
            $table->json('settings')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('activated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('activated_at')->nullable();
            $table->timestamps();
            $table->unique(['curriculum_adoption_revision_id', 'revision_number'], 'institution_config_revisions_adoption_revision_unique');
            $table->index(['curriculum_adoption_revision_id', 'status'], 'institution_config_revisions_adoption_status_index');
        });

        Schema::create('institution_curriculum_overrides', function (Blueprint $table) {
            $table->id();
            $table->foreignId('institution_config_revision_id')->constrained()->restrictOnDelete();
            $table->foreignId('curriculum_activity_id')->constrained()->restrictOnDelete();
            $table->string('field_code');
            $table->json('value');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['institution_config_revision_id', 'curriculum_activity_id', 'field_code'], 'institution_curriculum_overrides_config_activity_field_unique');
        });

        Schema::create('institution_activities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('institution_config_revision_id')->constrained()->restrictOnDelete();
            $table->string('stable_key');
            $table->string('kind');
            $table->unsignedInteger('position')->default(0);
            $table->string('title');
            $table->json('content')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['institution_config_revision_id', 'stable_key'], 'institution_activities_config_stable_key_unique');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('institution_activities');
        Schema::dropIfExists('institution_curriculum_overrides');
        Schema::dropIfExists('institution_config_revisions');
        Schema::dropIfExists('curriculum_adoption_revisions');
        Schema::dropIfExists('curriculum_adoptions');
    }
};
