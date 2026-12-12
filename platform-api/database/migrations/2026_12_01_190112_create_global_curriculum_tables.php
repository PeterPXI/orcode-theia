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
        Schema::create('global_curricula', function (Blueprint $table) {
            $table->id();
            $table->string('code')->unique();
            $table->string('title');
            $table->string('subject');
            $table->string('language', 12)->default('en');
            $table->string('status')->default('draft');
            $table->json('metadata')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('curriculum_versions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('global_curriculum_id')->constrained('global_curricula')->restrictOnDelete();
            $table->string('version_label');
            $table->string('title');
            $table->string('subject');
            $table->string('language', 12)->default('en');
            $table->string('status')->default('draft');
            $table->string('source_checksum', 128)->nullable();
            $table->text('change_summary')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('published_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('published_at')->nullable();
            $table->timestamps();
            $table->unique(['global_curriculum_id', 'version_label']);
            $table->index(['global_curriculum_id', 'status']);
        });

        Schema::create('curriculum_activities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('global_curriculum_id')->constrained('global_curricula')->restrictOnDelete();
            $table->string('stable_key');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['global_curriculum_id', 'stable_key']);
        });

        Schema::create('curriculum_activity_versions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('curriculum_version_id')->constrained()->restrictOnDelete();
            $table->foreignId('curriculum_activity_id')->constrained()->restrictOnDelete();
            $table->foreignId('parent_activity_id')->nullable()->constrained('curriculum_activities')->restrictOnDelete();
            $table->string('kind');
            $table->unsignedInteger('position')->default(0);
            $table->string('title');
            $table->json('content')->nullable();
            $table->timestamps();
            $table->unique(['curriculum_version_id', 'curriculum_activity_id']);
            $table->index(['curriculum_version_id', 'parent_activity_id', 'position']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('curriculum_activity_versions');
        Schema::dropIfExists('curriculum_activities');
        Schema::dropIfExists('curriculum_versions');
        Schema::dropIfExists('global_curricula');
    }
};
